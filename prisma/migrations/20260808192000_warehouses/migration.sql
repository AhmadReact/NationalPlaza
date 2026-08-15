-- AlterEnum
ALTER TYPE "StockMovementReason" ADD VALUE 'TRANSFER';

-- CreateTable
CREATE TABLE "warehouses" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "line1" TEXT,
    "line2" TEXT,
    "city" TEXT,
    "state" TEXT,
    "postal_code" TEXT,
    "country" TEXT NOT NULL DEFAULT 'US',
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "warehouses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "warehouse_stocks" (
    "id" UUID NOT NULL,
    "warehouse_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "warehouse_stocks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "warehouses_code_key" ON "warehouses"("code");

-- CreateIndex
CREATE INDEX "warehouses_code_idx" ON "warehouses"("code");

-- CreateIndex
CREATE INDEX "warehouses_is_default_idx" ON "warehouses"("is_default");

-- CreateIndex
CREATE INDEX "warehouses_is_active_idx" ON "warehouses"("is_active");

-- CreateIndex
CREATE INDEX "warehouses_deleted_at_idx" ON "warehouses"("deleted_at");

-- CreateIndex
CREATE INDEX "warehouse_stocks_warehouse_id_idx" ON "warehouse_stocks"("warehouse_id");

-- CreateIndex
CREATE INDEX "warehouse_stocks_product_id_idx" ON "warehouse_stocks"("product_id");

-- CreateIndex
CREATE INDEX "warehouse_stocks_quantity_idx" ON "warehouse_stocks"("quantity");

-- CreateIndex
CREATE UNIQUE INDEX "warehouse_stocks_warehouse_id_product_id_key" ON "warehouse_stocks"("warehouse_id", "product_id");

-- AddForeignKey
ALTER TABLE "warehouse_stocks" ADD CONSTRAINT "warehouse_stocks_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warehouse_stocks" ADD CONSTRAINT "warehouse_stocks_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Seed default warehouse
INSERT INTO "warehouses" (
  "id", "code", "name", "description", "city", "country",
  "is_default", "is_active", "created_at", "updated_at"
) VALUES (
  gen_random_uuid(),
  'MAIN',
  'Main Warehouse',
  'Default warehouse for existing inventory',
  'New York',
  'US',
  true,
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
);

-- Migrate existing product stock into default warehouse
INSERT INTO "warehouse_stocks" ("id", "warehouse_id", "product_id", "quantity", "created_at", "updated_at")
SELECT
  gen_random_uuid(),
  w.id,
  p.id,
  p.stock,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "products" p
CROSS JOIN "warehouses" w
WHERE w.code = 'MAIN'
  AND p.deleted_at IS NULL
  AND p.stock > 0;

-- Add warehouse_id to stock_movements (nullable first for backfill)
ALTER TABLE "stock_movements" ADD COLUMN "warehouse_id" UUID;

UPDATE "stock_movements" sm
SET "warehouse_id" = w.id
FROM "warehouses" w
WHERE w.code = 'MAIN'
  AND sm.warehouse_id IS NULL;

ALTER TABLE "stock_movements" ALTER COLUMN "warehouse_id" SET NOT NULL;

CREATE INDEX "stock_movements_warehouse_id_idx" ON "stock_movements"("warehouse_id");
CREATE INDEX "stock_movements_warehouse_id_created_at_idx" ON "stock_movements"("warehouse_id", "created_at");

ALTER TABLE "stock_movements"
  ADD CONSTRAINT "stock_movements_warehouse_id_fkey"
  FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "warehouse_stocks"
  ADD CONSTRAINT "warehouse_stocks_quantity_check" CHECK ("quantity" >= 0);
