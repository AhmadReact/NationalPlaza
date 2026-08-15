-- AlterEnum
ALTER TYPE "Permission" ADD VALUE 'NOTIFICATIONS';

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('EMAIL', 'SMS', 'PUSH');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PushPlatform" AS ENUM ('IOS', 'ANDROID', 'WEB');

-- AlterTable
ALTER TABLE "customer_preferences"
ADD COLUMN "push_notifications" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "notification_templates" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "channel" "NotificationChannel" NOT NULL,
    "subject" TEXT,
    "body" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "notification_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "template_id" UUID,
    "channel" "NotificationChannel" NOT NULL,
    "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
    "recipient" TEXT NOT NULL,
    "subject" TEXT,
    "body" TEXT NOT NULL,
    "error" TEXT,
    "provider_message_id" TEXT,
    "metadata" JSONB,
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "push_devices" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token" TEXT NOT NULL,
    "platform" "PushPlatform" NOT NULL,
    "label" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "push_devices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notification_templates_channel_idx" ON "notification_templates"("channel");
CREATE INDEX "notification_templates_is_active_idx" ON "notification_templates"("is_active");
CREATE INDEX "notification_templates_deleted_at_idx" ON "notification_templates"("deleted_at");
CREATE UNIQUE INDEX "notification_templates_code_channel_key" ON "notification_templates"("code", "channel");

CREATE INDEX "notifications_user_id_idx" ON "notifications"("user_id");
CREATE INDEX "notifications_template_id_idx" ON "notifications"("template_id");
CREATE INDEX "notifications_channel_idx" ON "notifications"("channel");
CREATE INDEX "notifications_status_idx" ON "notifications"("status");
CREATE INDEX "notifications_created_at_idx" ON "notifications"("created_at");
CREATE INDEX "notifications_recipient_idx" ON "notifications"("recipient");

CREATE UNIQUE INDEX "push_devices_token_key" ON "push_devices"("token");
CREATE INDEX "push_devices_user_id_idx" ON "push_devices"("user_id");
CREATE INDEX "push_devices_is_active_idx" ON "push_devices"("is_active");
CREATE INDEX "push_devices_platform_idx" ON "push_devices"("platform");

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "notification_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "push_devices" ADD CONSTRAINT "push_devices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Seed default templates
INSERT INTO "notification_templates" ("id", "code", "name", "description", "channel", "subject", "body", "is_active", "created_at", "updated_at")
VALUES
  (gen_random_uuid(), 'WELCOME', 'Welcome Email', 'Sent after registration', 'EMAIL',
   'Welcome to {{storeName}}, {{firstName}}!',
   '<p>Hi {{firstName}},</p><p>Welcome to {{storeName}}. We are glad to have you.</p>',
   true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'ORDER_CONFIRMATION', 'Order Confirmation Email', 'Sent after checkout', 'EMAIL',
   'Order {{orderNumber}} confirmed',
   '<p>Hi {{firstName}},</p><p>Your order <strong>{{orderNumber}}</strong> totaling {{total}} has been confirmed.</p>',
   true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'ORDER_SHIPPED', 'Order Shipped Email', 'Sent when order ships', 'EMAIL',
   'Order {{orderNumber}} has shipped',
   '<p>Hi {{firstName}},</p><p>Your order <strong>{{orderNumber}}</strong> is on the way.</p>',
   true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'ORDER_SHIPPED', 'Order Shipped SMS', 'SMS when order ships', 'SMS',
   NULL,
   'Hi {{firstName}}, order {{orderNumber}} has shipped. Track it in your account.',
   true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'ORDER_SHIPPED', 'Order Shipped Push', 'Push when order ships', 'PUSH',
   'Order shipped',
   'Order {{orderNumber}} is on the way.',
   true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'LOW_STOCK_ALERT', 'Low Stock Alert', 'Admin low-stock email', 'EMAIL',
   'Low stock: {{productName}}',
   '<p>Product <strong>{{productName}}</strong> ({{sku}}) is low: {{stock}} left (threshold {{lowStock}}).</p>',
   true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'GENERIC', 'Generic Push', 'Generic push notification', 'PUSH',
   '{{title}}',
   '{{message}}',
   true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
