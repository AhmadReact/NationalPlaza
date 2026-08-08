import {
  BadRequestException,
  Injectable,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import { extname, join, resolve } from 'path';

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

@Injectable()
export class LocalStorageService implements OnModuleInit {
  private readonly uploadRoot: string;
  private readonly publicPath: string;
  private readonly appUrl: string;
  readonly maxFileSizeBytes: number;

  constructor(private readonly configService: ConfigService) {
    const configuredDir = this.configService.get<string>('upload.dir') ?? 'uploads';
    this.uploadRoot = resolve(process.cwd(), configuredDir);
    this.publicPath = (
      this.configService.get<string>('upload.publicPath') ?? '/uploads'
    ).replace(/\/$/, '');
    this.appUrl = (
      this.configService.get<string>('appUrl') ?? 'http://localhost:3000'
    ).replace(/\/$/, '');
    const maxMb =
      this.configService.get<number>('upload.maxFileSizeMb') ?? 5;
    this.maxFileSizeBytes = maxMb * 1024 * 1024;
  }

  async onModuleInit(): Promise<void> {
    await fs.mkdir(this.uploadRoot, { recursive: true });
  }

  getUploadRoot(): string {
    return this.uploadRoot;
  }

  getPublicPath(): string {
    return this.publicPath;
  }

  assertImageFile(file: Express.Multer.File): void {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException(
        'Logo must be an image (jpeg, png, webp, gif, or svg)',
      );
    }

    if (file.size > this.maxFileSizeBytes) {
      throw new BadRequestException(
        `Logo exceeds maximum size of ${this.maxFileSizeBytes / (1024 * 1024)}MB`,
      );
    }
  }

  async saveImage(
    file: Express.Multer.File,
    folder: string,
  ): Promise<string> {
    this.assertImageFile(file);

    const directory = join(this.uploadRoot, folder);
    await fs.mkdir(directory, { recursive: true });

    const extension =
      MIME_EXTENSION[file.mimetype] ??
      (extname(file.originalname).toLowerCase() || '.png');
    const filename = `${randomUUID()}${extension}`;
    const absolutePath = join(directory, filename);

    await fs.writeFile(absolutePath, file.buffer);

    return `${this.appUrl}${this.publicPath}/${folder}/${filename}`;
  }

  async deleteByPublicUrl(url: string | null | undefined): Promise<void> {
    if (!url) {
      return;
    }

    const prefix = `${this.appUrl}${this.publicPath}/`;
    if (!url.startsWith(prefix)) {
      return;
    }

    const relativePath = url.slice(prefix.length);
    if (
      !relativePath ||
      relativePath.includes('..') ||
      relativePath.startsWith('/')
    ) {
      return;
    }

    const absolutePath = join(this.uploadRoot, relativePath);
    try {
      await fs.unlink(absolutePath);
    } catch {
      // File may already be gone — ignore
    }
  }
}
