-- AlterEnum
ALTER TYPE "WhatsAppEventType" ADD VALUE 'ADMIN_NEW_ORDER';

-- DropIndex
DROP INDEX "whatsapp_notifications_order_id_event_type_key";

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_notifications_order_id_event_type_phone_number_key" ON "whatsapp_notifications"("order_id", "event_type", "phone_number");
