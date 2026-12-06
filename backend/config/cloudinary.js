import { v2 as cloudinary } from 'cloudinary';
import multer from 'multer';
import crypto from 'crypto';
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  MAX_UPLOAD_SIZE_BYTES,
} from './constants.js';

// In-memory store for uploaded buffers when Cloudinary env vars are not set (preview mode only).
// Never writes to local disk so Vercel read-only filesystem constraints are always respected.
const memoryFileVault = new Map();

export function isCloudinaryConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

if (isCloudinaryConfigured()) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

// Mandatory memoryStorage for Vercel serverless compatibility (no /uploads disk writes)
export const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_SIZE_BYTES,
    files: 5,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_UPLOAD_MIME_TYPES.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(
        new Error(
          'Unsupported file format. Only JPEG, PNG, WEBP images and PDF documents are allowed.'
        )
      );
    }
  },
});

const ALLOWED_AVATAR_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_AVATAR_SIZE_BYTES = 3 * 1024 * 1024; // 3MB

export const avatarUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_AVATAR_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_AVATAR_MIME_TYPES.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(
        new Error(
          'Profile photo must be a JPEG, PNG, or WEBP image (max 3 MB).'
        )
      );
    }
  },
});

/**
 * Upload a Multer memory buffer directly to Cloudinary.
 * Falls back to a safe server-scoped preview endpoint when Cloudinary credentials are absent.
 */
export async function uploadBufferToStorage(file, folder = 'sahulat/provider-docs') {
  if (!file || !file.buffer) {
    throw new Error('No file buffer provided');
  }

  if (isCloudinaryConfigured()) {
    return new Promise((resolve, reject) => {
      const resourceType = file.mimetype === 'application/pdf' ? 'raw' : 'image';
      const stream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: resourceType,
          use_filename: false,
          unique_filename: true,
        },
        (error, result) => {
          if (error) return reject(error);
          resolve({
            url: result.secure_url,
            publicId: result.public_id,
            mimeType: file.mimetype,
            sizeBytes: file.size,
          });
        }
      );
      stream.end(file.buffer);
    });
  }

  // Safe in-memory buffer fallback for live preview (no disk write)
  const fileId = crypto.randomBytes(16).toString('hex');
  memoryFileVault.set(fileId, {
    buffer: file.buffer,
    mimeType: file.mimetype,
    originalName: file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_'),
    sizeBytes: file.size,
    createdAt: Date.now(),
  });

  return {
    url: `/api/uploads/preview/${fileId}`,
    publicId: `mem_${fileId}`,
    mimeType: file.mimetype,
    sizeBytes: file.size,
  };
}

export function getMemoryFile(fileId) {
  if (typeof fileId !== 'string' || !/^[a-f0-9]{32}$/.test(fileId)) {
    return null;
  }
  return memoryFileVault.get(fileId) || null;
}

export default cloudinary;
