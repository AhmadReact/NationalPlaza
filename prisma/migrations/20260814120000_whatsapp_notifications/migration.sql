-- AlterTable
ALTER TABLE "orders"
ADD COLUMN "courier" TEXT,
ADD COLUMN "tracking_number" TEXT,
ADD COLUMN "tracking_url" TEXT;

-- CreateEnum
CREATE TYPE "WhatsAppNotificationStatus" AS ENUM ('PENDING', 'SENT', 'FAILED');

-- CreateEnum
CREATE TYPE "WhatsAppEventType" AS ENUM (
  'ORDER_CONFIRMATION',
  'ORDER_PAID',
  'ORDER_PACKED',
  'ORDER_SHIPPED',
  'ORDER_DELIVERED',
  'ORDER_CANCELLED',
  'ORDER_RETURNED'
);

-- CreateTable
CREATE TABLE "whatsapp_notifications" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "customer_id" UUID,
    "phone_number" TEXT NOT NULL,
    "event_type" "WhatsAppEventType" NOT NULL,
    "template_name" TEXT NOT NULL,
    "status" "WhatsAppNotificationStatus" NOT NULL DEFAULT 'PENDING',
    "message_id" TEXT,
    "error_message" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_notifications_order_id_event_type_key" ON "whatsapp_notifications"("order_id", "event_type");

-- CreateIndex
CREATE INDEX "whatsapp_notifications_customer_id_idx" ON "whatsapp_notifications"("customer_id");

-- CreateIndex
CREATE INDEX "whatsapp_notifications_status_created_at_idx" ON "whatsapp_notifications"("status", "created_at");

-- CreateIndex
CREATE INDEX "whatsapp_notifications_created_at_idx" ON "whatsapp_notifications"("created_at");

-- AddForeignKey
ALTER TABLE "whatsapp_notifications" ADD CONSTRAINT "whatsapp_notifications_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whatsapp_notifications" ADD CONSTRAINT "whatsapp_notifications_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
