import {
  v2 as cloudinary,
  UploadApiErrorResponse,
  UploadApiOptions,
  UploadApiResponse,
} from 'cloudinary';
import streamifier from 'streamifier';
import { AppError } from '../utils/AppError';

export type CloudinaryResourceType = 'raw' | 'image' | 'auto';
export type CloudinaryDeleteResourceType = 'raw' | 'image';

export interface CloudinaryUploadOptions {
  folder?: string;
  publicId?: string;
  resourceType?: CloudinaryResourceType;
}

export interface CloudinaryUploadResult {
  secureUrl: string;
  publicId: string;
  bytes: number;
}

export interface CloudinaryDeleteResult {
  publicId: string;
  result: string;
}

export class CloudinaryServiceError extends AppError {
  constructor(
    message: string,
    statusCode = 502,
    code = 'CLOUDINARY_ERROR',
    details?: unknown
  ) {
    super(message, statusCode, code, details);
    this.name = 'CloudinaryServiceError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

const DEFAULT_CLOUDINARY_FOLDER = 'faya-nepal/publications';

function getCloudinaryCredentials(): {
  cloud_name: string;
  api_key: string;
  api_secret: string;
} {
  const cloud_name = process.env.CLOUDINARY_CLOUD_NAME?.trim() || '';
  const api_key = process.env.CLOUDINARY_API_KEY?.trim() || '';
  const api_secret = process.env.CLOUDINARY_API_SECRET?.trim() || '';

  const missing: string[] = [];
  if (!cloud_name) missing.push('CLOUDINARY_CLOUD_NAME');
  if (!api_key) missing.push('CLOUDINARY_API_KEY');
  if (!api_secret) missing.push('CLOUDINARY_API_SECRET');

  if (missing.length > 0) {
    throw new CloudinaryServiceError(
      `Missing Cloudinary configuration: ${missing.join(', ')}.`,
      500,
      'CLOUDINARY_NOT_CONFIGURED',
      { missing }
    );
  }

  return { cloud_name, api_key, api_secret };
}

function ensureCloudinaryConfigured(): void {
  const credentials = getCloudinaryCredentials();
  cloudinary.config({
    ...credentials,
    secure: true,
  });
}

// Eagerly configure the SDK when credentials are already present in process.env.
if (
  process.env.CLOUDINARY_CLOUD_NAME &&
  process.env.CLOUDINARY_API_KEY &&
  process.env.CLOUDINARY_API_SECRET
) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME.trim(),
    api_key: process.env.CLOUDINARY_API_KEY.trim(),
    api_secret: process.env.CLOUDINARY_API_SECRET.trim(),
    secure: true,
  });
}

/**
 * Streams an in-memory file Buffer directly to Cloudinary without writing
 * temporary files to local disk (Multer memoryStorage -> streamifier -> Cloudinary).
 */
export async function uploadBufferToCloudinary(
  buffer: Buffer,
  options: CloudinaryUploadOptions = {}
): Promise<CloudinaryUploadResult> {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new CloudinaryServiceError(
      'Upload file buffer must be a non-empty Buffer.',
      400,
      'INVALID_UPLOAD_BUFFER'
    );
  }

  ensureCloudinaryConfigured();

  const folder =
    options.folder?.trim() ||
    process.env.CLOUDINARY_FOLDER?.trim() ||
    DEFAULT_CLOUDINARY_FOLDER;

  const uploadOptions: UploadApiOptions = {
    folder,
    resource_type: options.resourceType ?? 'raw',
    ...(options.publicId?.trim() ? { public_id: options.publicId.trim() } : {}),
  };

  return new Promise<CloudinaryUploadResult>((resolve, reject) => {
    let settled = false;

    const rejectOnce = (error: CloudinaryServiceError): void => {
      if (!settled) {
        settled = true;
        reject(error);
      }
    };

    const resolveOnce = (result: CloudinaryUploadResult): void => {
      if (!settled) {
        settled = true;
        resolve(result);
      }
    };

    const uploadStream = cloudinary.uploader.upload_stream(
      uploadOptions,
      (
        error: UploadApiErrorResponse | undefined,
        result: UploadApiResponse | undefined
      ) => {
        if (error) {
          rejectOnce(
            new CloudinaryServiceError(
              error.message || 'Failed to upload file stream to Cloudinary.',
              error.http_code && error.http_code >= 400 && error.http_code < 500
                ? error.http_code
                : 502,
              'CLOUDINARY_UPLOAD_FAILED',
              { httpCode: error.http_code }
            )
          );
          return;
        }

        if (!result || !result.secure_url || !result.public_id) {
          rejectOnce(
            new CloudinaryServiceError(
              'Cloudinary upload completed without returning asset metadata.',
              502,
              'CLOUDINARY_EMPTY_RESPONSE'
            )
          );
          return;
        }

        resolveOnce({
          secureUrl: result.secure_url,
          publicId: result.public_id,
          bytes: typeof result.bytes === 'number' ? result.bytes : buffer.length,
        });
      }
    );

    const readStream = streamifier.createReadStream(buffer);

    readStream.on('error', (streamError: Error) => {
      rejectOnce(
        new CloudinaryServiceError(
          `Failed reading in-memory buffer stream: ${streamError.message}`,
          500,
          'STREAM_READ_ERROR'
        )
      );
    });

    uploadStream.on('error', (streamError: Error) => {
      rejectOnce(
        new CloudinaryServiceError(
          `Cloudinary upload stream error: ${streamError.message}`,
          502,
          'CLOUDINARY_STREAM_ERROR'
        )
      );
    });

    readStream.pipe(uploadStream);
  });
}

/**
 * Deletes an uploaded asset from Cloudinary (used when deleting a publication
 * or rolling back an upload if a database write fails).
 */
export async function deleteFromCloudinary(
  publicId: string,
  resourceType: CloudinaryDeleteResourceType = 'raw'
): Promise<CloudinaryDeleteResult> {
  const normalizedPublicId = publicId.trim();
  if (!normalizedPublicId) {
    throw new CloudinaryServiceError(
      'Cloudinary publicId is required for deletion.',
      400,
      'INVALID_PUBLIC_ID'
    );
  }

  ensureCloudinaryConfigured();

  try {
    const response = (await cloudinary.uploader.destroy(normalizedPublicId, {
      resource_type: resourceType,
      invalidate: true,
    })) as { result?: string };

    const resultStatus = response?.result || 'unknown';

    if (resultStatus !== 'ok' && resultStatus !== 'not found') {
      throw new CloudinaryServiceError(
        `Cloudinary failed to delete asset '${normalizedPublicId}' (result: ${resultStatus}).`,
        502,
        'CLOUDINARY_DELETE_FAILED',
        { publicId: normalizedPublicId, result: resultStatus }
      );
    }

    return {
      publicId: normalizedPublicId,
      result: resultStatus,
    };
  } catch (error) {
    if (error instanceof CloudinaryServiceError) {
      throw error;
    }

    const message =
      error instanceof Error ? error.message : 'Unknown Cloudinary delete error.';
    throw new CloudinaryServiceError(
      `Failed to delete asset from Cloudinary: ${message}`,
      502,
      'CLOUDINARY_DELETE_FAILED',
      { publicId: normalizedPublicId }
    );
  }
}
