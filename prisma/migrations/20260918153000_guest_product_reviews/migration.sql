-- AlterTable
ALTER TABLE "product_reviews" ALTER COLUMN "user_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "product_reviews" ADD COLUMN "guest_email" TEXT,
ADD COLUMN "guest_display_name" TEXT;

-- CreateIndex
CREATE INDEX "product_reviews_guest_email_idx" ON "product_reviews"("guest_email");

-- CreateIndex
CREATE UNIQUE INDEX "product_reviews_product_id_guest_email_key" ON "product_reviews"("product_id", "guest_email");

-- Author must be an account or a guest identity
ALTER TABLE "product_reviews" ADD CONSTRAINT "product_reviews_author_check" CHECK (
  "user_id" IS NOT NULL OR "guest_email" IS NOT NULL
);
