import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { PrismaClient } from '../generated/prisma/client';
import { AppLoggerService } from '../common/logger/app-logger.service';

function sanitizeDatabaseUrl(url: string): string {
  return url
    .replace(/[?&]sslmode=[^&]*/g, '')
    .replace(/\?&/, '?')
    .replace(/\?$/, '');
}

/**
 * NestJS PrismaService for Supabase PostgreSQL.
 *
 * Uses DATABASE_URL (Session/Transaction pooler).
 * Migrations/seed use DIRECT_URL via prisma.config.ts — not this service.
 */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly pool: Pool;

  constructor(
    configService: ConfigService,
    private readonly logger: AppLoggerService,
  ) {
    const connectionString = sanitizeDatabaseUrl(
      configService.getOrThrow<string>('database.url'),
    );

    const pool = new Pool({
      connectionString,
      max: Number(process.env.DB_POOL_MAX ?? 10),
      idleTimeoutMillis: Number(process.env.DB_POOL_IDLE_MS ?? 30_000),
      connectionTimeoutMillis: Number(process.env.DB_POOL_TIMEOUT_MS ?? 10_000),
      ssl: { rejectUnauthorized: false },
    });

    const adapter = new PrismaPg(pool);
    super({ adapter });

    this.pool = pool;
    this.logger.setContext(PrismaService.name);
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
    this.logger.log('Prisma connected to Supabase PostgreSQL (pooled)');
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
    await this.pool.end();
    this.logger.log('Prisma disconnected from Supabase PostgreSQL');
  }
}
