-- CreateEnum
CREATE TYPE "HomeSectionType" AS ENUM ('CATEGORY_PRODUCTS', 'FEATURED_PRODUCTS');

-- AlterTable
ALTER TABLE "categories"
ADD COLUMN "show_on_home" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "home_sort_order" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "categories_show_on_home_is_active_home_sort_order_idx"
ON "categories"("show_on_home", "is_active", "home_sort_order");

-- CreateTable
CREATE TABLE "home_sections" (
    "id" UUID NOT NULL,
    "title" TEXT,
    "type" "HomeSectionType" NOT NULL,
    "category_id" UUID,
    "product_limit" INTEGER NOT NULL DEFAULT 4,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "home_sections_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "home_sections_is_active_sort_order_idx" ON "home_sections"("is_active", "sort_order");

-- CreateIndex
CREATE INDEX "home_sections_category_id_idx" ON "home_sections"("category_id");

-- AddForeignKey
ALTER TABLE "home_sections" ADD CONSTRAINT "home_sections_category_id_fkey"
FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
