# Week 4 — Cloudinary Direct Streaming & Atomic Publication Download Notes

**Prepared by:** Anmol Poudel (Backend & System Architecture Lead)  
**For:** Ashutosh Basnet (API Controllers / Full-Stack) & Parjun (Frontend - Next.js)  
**Branch:** `anmol`  
**Scope:** Zero-disk-write Cloudinary buffer streaming (`backend/src/services/cloudinary.service.ts`) and concurrency-safe PDF download tracking with CDN redirect (`backend/src/modules/publications/publication.download.ts`).

---

## 1. Zero-Disk-Write Streaming Pipeline

Traditional file uploads write temporary files to local server storage (`uploads/`) before transferring them to cloud object storage, which creates disk cleanup hazards and breaks on ephemeral containers (Render, Railway, Cloud Run).

Our Week 4 upload pipeline streams bytes directly from RAM to Cloudinary:

```text
Client (multipart/form-data)
  -> Multer (memoryStorage, MIME + size validation)
  -> req.file.buffer (Node.js Buffer)
  -> streamifier.createReadStream(buffer)
  -> cloudinary.uploader.upload_stream({ folder, resource_type })
  -> Cloudinary CDN (returns secureUrl, publicId, bytes)
```

### Environment Variables (`backend/.env`)

```env
CLOUDINARY_CLOUD_NAME="your-cloud-name"
CLOUDINARY_API_KEY="your-api-key"
CLOUDINARY_API_SECRET="your-api-secret"
CLOUDINARY_FOLDER="faya-nepal/publications"
```

### Key Safeguards in `cloudinary.service.ts`
- **Fail-fast credential checks:** Missing `CLOUDINARY_*` environment variables throw a typed `CloudinaryServiceError` (`500 CLOUDINARY_NOT_CONFIGURED`) before attempting network I/O.
- **Buffer & stream guards:** Empty or invalid buffers fail immediately (`400 INVALID_UPLOAD_BUFFER`), and both `readStream` and `uploadStream` error events are caught with a single-settlement guard so promises never double-reject or leave unhandled stream exceptions.
- **Cleanup helper (`deleteFromCloudinary`):** Deletes orphaned Cloudinary assets (`invalidate: true`) when a publication is deleted or when a database `prisma.publication.create` fails after a successful upload.

---

## 2. Atomic Download Tracking & CDN Redirect (`publication.download.ts`)

### Concurrency-Safe Counter (`incrementDownloadCount`)
Instead of a read-modify-write cycle (`downloadCount: existing.downloadCount + 1`), which drops counts under concurrent downloads, `incrementDownloadCount` issues a single atomic PostgreSQL update via Prisma:

```ts
await prisma.publication.update({
  where: { id: publicationId },
  data: {
    downloadCount: {
      increment: 1,
    },
  },
});
```

### Non-Buffering `302` CDN Redirect (`handlePublicationDownload`)
- Validates the route `:id` parameter and looks up the publication (`id`, `fileUrl`).
- Returns a standardized `404` `ApiResponse<null>` (`PUBLICATION_NOT_FOUND`) if missing.
- Atomically increments `downloadCount` in PostgreSQL.
- Responds with `res.redirect(302, publication.fileUrl)` so the client fetches the PDF directly from Cloudinary's global CDN edge instead of streaming multi-megabyte files through the Express process.

---

## 3. Controller & Route Integration Guide (for Ashutosh)

### 3.1 Uploading a Publication (`POST /api/v1/publications`)

Use `multer.memoryStorage()` so Express never touches local disk, upload the buffer with `uploadBufferToCloudinary` (`resourceType: 'raw'` for PDFs), and clean up the uploaded Cloudinary asset if Prisma insertion fails:

```ts
import { NextFunction, Request, Response } from 'express';
import prisma from '../../config/db';
import {
  deleteFromCloudinary,
  uploadBufferToCloudinary,
} from '../../services/cloudinary.service';
import { ApiResponse } from '../../types/api.types';
import { AppError } from '../../utils/AppError';

export async function createPublicationHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  let uploadedPublicId: string | null = null;

  try {
    if (!req.file) {
      throw new AppError('PDF document file is required.', 400, 'FILE_REQUIRED');
    }
    if (!req.user) {
      throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
    }

    const uploaded = await uploadBufferToCloudinary(req.file.buffer, {
      folder: process.env.CLOUDINARY_FOLDER || 'faya-nepal/publications',
      resourceType: 'raw',
    });
    uploadedPublicId = uploaded.publicId;

    const publication = await prisma.publication.create({
      data: {
        authorId: req.user.userId,
        title: req.body.title,
        slug: req.body.slug,
        description: req.body.description ?? null,
        category: req.body.category,
        fiscalYear: req.body.fiscalYear,
        fileUrl: uploaded.secureUrl,
        fileSizeBytes: uploaded.bytes,
      },
    });

    const response: ApiResponse<typeof publication> = {
      success: true,
      data: publication,
      error: null,
    };

    res.status(201).json(response);
  } catch (error) {
    // Clean up orphaned Cloudinary file if PostgreSQL insert fails
    if (uploadedPublicId) {
      await deleteFromCloudinary(uploadedPublicId, 'raw').catch((cleanupErr) => {
        console.error('[Cloudinary Cleanup Failed]', cleanupErr);
      });
    }
    next(error);
  }
}
```

### 3.2 Wiring the Download Endpoint (`GET /api/v1/publications/:id/download`)

Mount `handlePublicationDownload` directly as a public `GET` route in `backend/src/modules/publications/publication.routes.ts`:

```ts
import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.middleware';
import { handlePublicationDownload } from './publication.download';

const publicationRouter = Router();

// Public CDN redirect + atomic download counter
publicationRouter.get('/:id/download', handlePublicationDownload);

// Protected CMS upload route (combine with multer.memoryStorage() + Zod validation)
// publicationRouter.post(
//   '/',
//   authenticate,
//   requireRole('SUPER_ADMIN', 'PROGRAM_EDITOR'),
//   uploadPdfMiddleware,
//   createPublicationHandler
// );

export default publicationRouter;
```
