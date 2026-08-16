-- CreateEnum
CREATE TYPE "EmailNotificationType" AS ENUM (
    'ORDER_CONFIRMATION',
    'ORDER_STATUS',
    'ORDER_SHIPPED',
    'ORDER_DELIVERED',
    'ORDER_CANCELLED'
);

-- CreateEnum
CREATE TYPE "EmailNotificationStatus" AS ENUM ('PENDING', 'SENT', 'FAILED');

-- CreateTable
CREATE TABLE "email_notifications" (
    "id" UUID NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "order_id" UUID,
    "customer_id" UUID,
    "recipient" TEXT NOT NULL,
    "type" "EmailNotificationType" NOT NULL,
    "subject" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'resend',
    "provider_message_id" TEXT,
    "status" "EmailNotificationStatus" NOT NULL DEFAULT 'PENDING',
    "error_message" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "email_notifications_idempotency_key_key" ON "email_notifications"("idempotency_key");

-- CreateIndex
CREATE INDEX "email_notifications_order_id_idx" ON "email_notifications"("order_id");

-- CreateIndex
CREATE INDEX "email_notifications_customer_id_idx" ON "email_notifications"("customer_id");

-- CreateIndex
CREATE INDEX "email_notifications_type_idx" ON "email_notifications"("type");

-- CreateIndex
CREATE INDEX "email_notifications_status_created_at_idx" ON "email_notifications"("status", "created_at");

-- CreateIndex
CREATE INDEX "email_notifications_recipient_idx" ON "email_notifications"("recipient");

-- CreateIndex
CREATE INDEX "email_notifications_created_at_idx" ON "email_notifications"("created_at");

-- CreateIndex
CREATE INDEX "email_notifications_provider_message_id_idx" ON "email_notifications"("provider_message_id");

-- AddForeignKey
ALTER TABLE "email_notifications" ADD CONSTRAINT "email_notifications_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_notifications" ADD CONSTRAINT "email_notifications_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
