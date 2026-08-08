-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPENDED');

-- AlterTable: add new columns (nullable first where needed for backfill)
ALTER TABLE "users"
ADD COLUMN "phone" TEXT,
ADD COLUMN "avatar" TEXT,
ADD COLUMN "status" "UserStatus",
ADD COLUMN "deleted_at" TIMESTAMP(3);

-- Backfill required name fields for any existing nulls
UPDATE "users"
SET "first_name" = COALESCE("first_name", 'User')
WHERE "first_name" IS NULL;

UPDATE "users"
SET "last_name" = COALESCE("last_name", 'Account')
WHERE "last_name" IS NULL;

-- Map legacy is_active boolean to status enum
UPDATE "users"
SET "status" = CASE
  WHEN "is_active" = true THEN 'ACTIVE'::"UserStatus"
  ELSE 'INACTIVE'::"UserStatus"
END
WHERE "status" IS NULL;

-- Enforce NOT NULL / defaults on new required columns
ALTER TABLE "users"
ALTER COLUMN "first_name" SET NOT NULL,
ALTER COLUMN "last_name" SET NOT NULL,
ALTER COLUMN "status" SET NOT NULL,
ALTER COLUMN "status" SET DEFAULT 'ACTIVE'::"UserStatus";

-- Drop legacy column
ALTER TABLE "users" DROP COLUMN "is_active";

-- CreateIndex
CREATE INDEX "users_status_idx" ON "users"("status");

-- CreateIndex
CREATE INDEX "users_deleted_at_idx" ON "users"("deleted_at");
