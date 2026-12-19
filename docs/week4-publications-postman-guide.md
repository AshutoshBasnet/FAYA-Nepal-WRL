# Week 4 — Publications Hub & PDF Upload Postman Testing Guide

**Module:** `backend/src/modules/publications/` & `backend/src/middlewares/upload.middleware.ts`  
**Base URL:** `http://localhost:5000/api/v1/publications`  
**Standard Envelope:** `{ "success": boolean, "data": T | null, "error": { "code": string, "message": string, "details"?: object } | null, "meta"?: { page, limit, total, totalPages } }`

---

## Prerequisites & Environment

1. Ensure PostgreSQL is running and migrations/seeds are applied in `backend/`.
2. Set Cloudinary credentials in `backend/.env` before testing multipart PDF uploads:
   ```env
   CLOUDINARY_CLOUD_NAME="your-cloud-name"
   CLOUDINARY_API_KEY="your-api-key"
   CLOUDINARY_API_SECRET="your-api-secret"
   CLOUDINARY_FOLDER="faya-nepal/publications"
   ```
3. Obtain Bearer tokens via `POST /api/v1/auth/login`:
   - `{{superAdminToken}}` — `admin@fayanepal.org` (`SUPER_ADMIN`)
   - `{{editorToken}}` — `editor@fayanepal.org` (`PROGRAM_EDITOR`)
   - `{{hrToken}}` — `hr@fayanepal.org` (`HR_STAFF`)

---

## 1. Postman Request Specifications

### 1.1 `POST /api/v1/publications` — Multipart PDF Upload (`SUPER_ADMIN`, `PROGRAM_EDITOR`)
Uploads a PDF (<= 10 MB) into memory via Multer, validates metadata with Zod, streams directly to Cloudinary (`resourceType: 'raw'`), extracts `fileSizeBytes`, sets `authorId` from the JWT, and saves to PostgreSQL.

- **Method & URL:** `POST http://localhost:5000/api/v1/publications`
- **Headers:**
  - `Authorization: Bearer {{editorToken}}`
  - *(Do **not** manually set `Content-Type` — Postman sets `multipart/form-data; boundary=...` automatically.)*
- **Body (`form-data`):**

  | Key | Type | Value |
  | :--- | :--- | :--- |
  | `file` | **File** | Select a valid `.pdf` file (<= 10 MB) |
  | `title` | Text | `FAYA Nepal Annual Progress & Audit Report FY 2081/082` |
  | `category` | Text | `ANNUAL_REPORT` |
  | `fiscalYear` | Text | `2081/082` |
  | `description` | Text | `Annual programmatic and financial transparency report for FY 2081/082.` |
  | `slug` *(optional)* | Text | *(omit to auto-slugify from `title`)* |

- **Expected Response (`201 Created`):**
  ```json
  {
    "success": true,
    "data": {
      "id": "<uuid>",
      "authorId": "<author-uuid>",
      "title": "FAYA Nepal Annual Progress & Audit Report FY 2081/082",
      "slug": "faya-nepal-annual-progress-audit-report-fy-2081-082",
      "description": "Annual programmatic and financial transparency report for FY 2081/082.",
      "category": "ANNUAL_REPORT",
      "fileUrl": "https://res.cloudinary.com/<cloud>/raw/upload/...",
      "fileSizeBytes": 245120,
      "fiscalYear": "2081/082",
      "downloadCount": 0,
      "publishedAt": "2026-12-19T14:00:00.000Z",
      "createdAt": "2026-12-19T14:00:00.000Z",
      "updatedAt": "2026-12-19T14:00:00.000Z",
      "author": {
        "id": "<author-uuid>",
        "name": "Ashutosh Basnet (Program Editor)"
      }
    },
    "error": null
  }
  ```

*(Metadata-only alternative: send `application/json` with `"fileUrl": "https://..."` and `"fileSizeBytes": 102400` if uploading metadata without a file attachment.)*

---

### 1.2 `GET /api/v1/publications` — Filtered & Paginated List (Public)
Lists publications with pagination (`page`, `limit`) and dynamic filters (`category`, `fiscalYear`, `search`).

- **All Publications (Default `page=1&limit=10`):**
  `GET http://localhost:5000/api/v1/publications`
- **Filtered & Searched Example:**
  `GET http://localhost:5000/api/v1/publications?category=ANNUAL_REPORT&fiscalYear=2081/082&search=audit`
- **Paginated Example:**
  `GET http://localhost:5000/api/v1/publications?page=1&limit=5`
- **Expected Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": [
      {
        "id": "<uuid>",
        "title": "FAYA Nepal Annual Progress & Audit Report FY 2081/082",
        "category": "ANNUAL_REPORT",
        "fiscalYear": "2081/082",
        "downloadCount": 0,
        "author": {
          "id": "<author-uuid>",
          "name": "Ashutosh Basnet (Program Editor)"
        }
      }
    ],
    "error": null,
    "meta": {
      "page": 1,
      "limit": 10,
      "total": 1,
      "totalPages": 1
    }
  }
  ```

---

### 1.3 `GET /api/v1/publications/:id` — Single Publication Detail (Public)
- **Method & URL:** `GET http://localhost:5000/api/v1/publications/{{publicationId}}`
- **Expected Response (`200 OK`):** Returns the publication object with `author: { id, name }` (never exposes `passwordHash`).

---

### 1.4 `GET /api/v1/publications/:id/download` — Atomic Download Redirect (Public)
Atomically increments `downloadCount` in PostgreSQL and returns a `302 Found` redirect straight to the Cloudinary CDN URL.

- **Method & URL:** `GET http://localhost:5000/api/v1/publications/{{publicationId}}/download`
- **Postman Setting:** Open the request's **Settings** tab and turn **Automatically follow redirects** **OFF** to inspect the `302` response directly.
- **Verification Steps:**
  1. Send `GET /api/v1/publications/{{publicationId}}/download`.
  2. Verify status is **`302 Found`** and response header `Location` matches the publication's `fileUrl`.
  3. Call `GET /api/v1/publications/{{publicationId}}` again and verify `data.downloadCount` increased by `1`.

---

### 1.5 `DELETE /api/v1/publications/:id` (`SUPER_ADMIN`, `PROGRAM_EDITOR`)
- **Method & URL:** `DELETE http://localhost:5000/api/v1/publications/{{publicationId}}`
- **Headers:**
  - `Authorization: Bearer {{editorToken}}` (or `{{superAdminToken}}`)
- **Expected Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "id": "{{publicationId}}",
      "message": "Publication deleted successfully."
    },
    "error": null
  }
  ```

---

## 2. Negative & Security Test Checklist

| # | Endpoint | Test Scenario | Expected Status & Error Code |
| :--- | :--- | :--- | :--- |
| 1 | `POST /publications` | Upload a **`.jpg` image** or **`.exe` executable** in `file` | `400` — `INVALID_FILE_TYPE` (`Only PDF files (application/pdf with .pdf extension) are allowed.`) |
| 2 | `POST /publications` | Upload a **`.pdf` file larger than 10 MB** (e.g. 11 MB) | `400` — `FILE_TOO_LARGE` (`Uploaded PDF exceeds the maximum allowed size of 10 MB.`) |
| 3 | `POST /publications` | Missing required fields (`title`, `category`, or `fiscalYear`) | `400` — `VALIDATION_ERROR` with field-level `error.details` |
| 4 | `POST /publications` | Invalid `fiscalYear` (e.g. `"2081"` or `"FY25"`) or invalid `category` | `400` — `VALIDATION_ERROR` |
| 5 | `POST /publications` | Valid metadata with **no `file` attachment** and **no `fileUrl`** | `400` — `FILE_REQUIRED` |
| 6 | `GET /publications?category=INVALID` | Invalid category enum in query string | `400` — `VALIDATION_ERROR` |
| 7 | `POST /publications` | Missing `Authorization` Bearer token | `401` — `UNAUTHORIZED` |
| 8 | `DELETE /publications/:id` | Valid token for **`HR_STAFF`** (`{{hrToken}}`) | `403` — `FORBIDDEN` |
| 9 | `POST /publications` | Valid token for **`HR_STAFF`** (`{{hrToken}}`) | `403` — `FORBIDDEN` |
| 10 | `GET /publications/00000000-0000-4000-8000-000000000000` | Unknown publication UUID | `404` — `PUBLICATION_NOT_FOUND` |
| 11 | `GET /publications/00000000-0000-4000-8000-000000000000/download` | Download unknown publication UUID | `404` — `PUBLICATION_NOT_FOUND` |
| 12 | `DELETE /publications/00000000-0000-4000-8000-000000000000` | Delete unknown publication UUID (as `SUPER_ADMIN` or `PROGRAM_EDITOR`) | `404` — `PUBLICATION_NOT_FOUND` |
