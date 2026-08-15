import { BadRequestException } from '@nestjs/common';
import { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { memoryStorage } from 'multer';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/svg+xml',
]);

export function createImageUploadOptions(
  maxFileSizeBytes: number,
  maxFiles = 1,
): MulterOptions {
  return {
    storage: memoryStorage(),
    limits: {
      fileSize: maxFileSizeBytes,
      files: maxFiles,
    },
    fileFilter: (_req, file, callback) => {
      if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
        callback(
          new BadRequestException(
            'File must be an image (jpeg, png, webp, gif, or svg)',
          ),
          false,
        );
        return;
      }
      callback(null, true);
    },
  };
}
