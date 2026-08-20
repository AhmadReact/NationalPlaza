-- CreateTable
CREATE TABLE "checkout_otps" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "guest_token" UUID,
    "phone" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "verified_at" TIMESTAMP(3),
    "consumed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "checkout_otps_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "checkout_otps_user_id_created_at_idx" ON "checkout_otps"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "checkout_otps_guest_token_created_at_idx" ON "checkout_otps"("guest_token", "created_at");

-- CreateIndex
CREATE INDEX "checkout_otps_phone_created_at_idx" ON "checkout_otps"("phone", "created_at");

-- CreateIndex
CREATE INDEX "checkout_otps_expires_at_idx" ON "checkout_otps"("expires_at");

-- AddForeignKey
ALTER TABLE "checkout_otps" ADD CONSTRAINT "checkout_otps_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
