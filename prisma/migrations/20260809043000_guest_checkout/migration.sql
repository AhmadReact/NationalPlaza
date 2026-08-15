-- AlterTable
ALTER TABLE "orders" ALTER COLUMN "user_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN "guest_email" TEXT,
ADD COLUMN "guest_phone" TEXT;

-- CreateIndex
CREATE INDEX "orders_guest_email_idx" ON "orders"("guest_email");

-- AlterTable
ALTER TABLE "coupon_redemptions" ALTER COLUMN "user_id" DROP NOT NULL;
