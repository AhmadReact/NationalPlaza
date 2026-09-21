-- AlterTable
ALTER TABLE "product_reviews" ADD COLUMN "order_id" UUID;

-- CreateIndex
CREATE INDEX "product_reviews_order_id_idx" ON "product_reviews"("order_id");

-- DropIndex
DROP INDEX "product_reviews_product_id_user_id_key";

-- DropIndex
DROP INDEX "product_reviews_product_id_guest_email_key";

-- CreateIndex
CREATE UNIQUE INDEX "product_reviews_order_id_product_id_key" ON "product_reviews"("order_id", "product_id");

-- AddForeignKey
ALTER TABLE "product_reviews" ADD CONSTRAINT "product_reviews_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
