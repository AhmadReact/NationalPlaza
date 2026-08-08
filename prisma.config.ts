import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

/**
 * Prisma CLI configuration (Prisma 7).
 *
 * Supabase dual-URL pattern:
 * - DIRECT_URL   → direct Postgres (port 5432). Used by migrate/db push/introspect.
 * - DATABASE_URL → Supavisor pooler (port 6543). Used only by the NestJS app at runtime.
 *
 * Prisma CLI never reads DATABASE_URL from this file — the app wires the pooler
 * through PrismaPg in PrismaService.
 */
export default defineConfig({
  // Path to the Prisma schema (models + generator + datasource provider)
  schema: 'prisma/schema.prisma',

  migrations: {
    // Where `prisma migrate` writes SQL migration folders
    path: 'prisma/migrations',

    // Command executed by `prisma db seed` (and optionally after migrate reset)
    seed: 'tsx prisma/seed.ts',
  },

  datasource: {
    // MUST be the direct (non-pooled) Supabase URL.
    // Migrations need a session-capable connection; transaction poolers break migrate.
    url: env('DIRECT_URL'),
  },
});
