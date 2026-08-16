import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';
import { extname } from 'path';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/svg+xml',
]);

const MIME_EXTENSION: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/svg+xml': '.svg',
};

export type UploadedStorageObject = {
  path: string;
  url: string;
};

@Injectable()
export class SupabaseStorageService implements OnModuleInit {
  private readonly logger = new Logger(SupabaseStorageService.name);
  private client: SupabaseClient | null = null;
  private readonly bucket: string;
  readonly maxFileSizeBytes: number;

  constructor(private readonly configService: ConfigService) {
    this.bucket =
      this.configService.get<string>('supabase.storageBucket') ??
      'product-images';
    const maxMb = this.configService.get<number>('upload.maxFileSizeMb') ?? 5;
    this.maxFileSizeBytes = maxMb * 1024 * 1024;
  }

  async onModuleInit(): Promise<void> {
    const url = this.configService.get<string>('supabase.url');
    const serviceRoleKey = this.configService.get<string>(
      'supabase.serviceRoleKey',
    );

    if (!url || !serviceRoleKey) {
      this.logger.warn(
        'SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set — product image uploads are disabled until configured',
      );
      return;
    }

    this.client = createClient(url, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    await this.ensureBucket();
  }

  assertImageFile(file: Express.Multer.File): void {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException(
        'File must be an image (jpeg, png, webp, gif, or svg)',
      );
    }

    if (file.size > this.maxFileSizeBytes) {
      throw new BadRequestException(
        `Image exceeds maximum size of ${this.maxFileSizeBytes / (1024 * 1024)}MB`,
      );
    }
  }

  async uploadImage(
    file: Express.Multer.File,
    folder: string,
  ): Promise<UploadedStorageObject> {
    this.assertImageFile(file);
    const client = this.requireClient();

    const extension =
      MIME_EXTENSION[file.mimetype] ??
      (extname(file.originalname).toLowerCase() || '.png');
    const path = `${folder.replace(/^\/+|\/+$/g, '')}/${randomUUID()}${extension}`;

    const { error } = await client.storage
      .from(this.bucket)
      .upload(path, file.buffer, {
        contentType: file.mimetype,
        upsert: false,
        cacheControl: '3600',
      });

    if (error) {
      this.logger.error(`Supabase upload failed: ${error.message}`);
      throw new BadRequestException(`Failed to upload image: ${error.message}`);
    }

    const {
      data: { publicUrl },
    } = client.storage.from(this.bucket).getPublicUrl(path);

    return { path, url: publicUrl };
  }

  async deleteByPath(path: string | null | undefined): Promise<void> {
    if (!path) {
      return;
    }

    const client = this.client;
    if (!client) {
      this.logger.warn(
        `Skipping storage delete; Supabase not configured: ${path}`,
      );
      return;
    }

    const { error } = await client.storage.from(this.bucket).remove([path]);
    if (error) {
      this.logger.warn(
        `Failed to delete storage object ${path}: ${error.message}`,
      );
    }
  }

  async deleteManyByPaths(paths: string[]): Promise<void> {
    const uniquePaths = [...new Set(paths.filter(Boolean))];
    if (uniquePaths.length === 0) {
      return;
    }

    const client = this.client;
    if (!client) {
      this.logger.warn('Skipping storage delete; Supabase not configured');
      return;
    }

    const { error } = await client.storage
      .from(this.bucket)
      .remove(uniquePaths);
    if (error) {
      this.logger.warn(`Failed to delete storage objects: ${error.message}`);
    }
  }

  private requireClient(): SupabaseClient {
    if (!this.client) {
      throw new ServiceUnavailableException(
        'Supabase Storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.',
      );
    }
    return this.client;
  }

  private async ensureBucket(): Promise<void> {
    const client = this.requireClient();

    const { data: existing, error: getError } = await client.storage.getBucket(
      this.bucket,
    );

    if (existing) {
      return;
    }

    // getBucket returns an error when the bucket does not exist
    if (getError && !/not found|does not exist/i.test(getError.message)) {
      this.logger.warn(
        `Unable to verify storage bucket "${this.bucket}": ${getError.message}`,
      );
      return;
    }

    const { error: createError } = await client.storage.createBucket(
      this.bucket,
      {
        public: true,
        fileSizeLimit: this.maxFileSizeBytes,
        allowedMimeTypes: [...ALLOWED_MIME_TYPES],
      },
    );

    if (createError) {
      if (/already exists/i.test(createError.message)) {
        return;
      }
      this.logger.warn(
        `Unable to create storage bucket "${this.bucket}": ${createError.message}. Create it manually in the Supabase dashboard (public).`,
      );
      return;
    }

    this.logger.log(`Created public Supabase storage bucket "${this.bucket}"`);
  }
}
