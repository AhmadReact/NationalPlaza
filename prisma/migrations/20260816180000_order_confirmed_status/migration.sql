-- Replace OrderStatus: PAID/PACKED -> CONFIRMED
CREATE TYPE "OrderStatus_new" AS ENUM (
  'PENDING',
  'CONFIRMED',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
  'RETURNED'
);

ALTER TABLE "orders" ALTER COLUMN "status" DROP DEFAULT;

ALTER TABLE "orders"
  ALTER COLUMN "status" TYPE "OrderStatus_new"
  USING (
    CASE "status"::text
      WHEN 'PAID' THEN 'CONFIRMED'::"OrderStatus_new"
      WHEN 'PACKED' THEN 'CONFIRMED'::"OrderStatus_new"
      ELSE "status"::text::"OrderStatus_new"
    END
  );

DROP TYPE "OrderStatus";

ALTER TYPE "OrderStatus_new" RENAME TO "OrderStatus";

ALTER TABLE "orders" ALTER COLUMN "status" SET DEFAULT 'PENDING'::"OrderStatus";

-- Replace WhatsAppEventType: ORDER_PAID/ORDER_PACKED -> ORDER_CONFIRMED
-- Keep one row per order when both PAID and PACKED notifications exist.
DELETE FROM "whatsapp_notifications" packed
USING "whatsapp_notifications" paid
WHERE packed.order_id = paid.order_id
  AND packed.event_type = 'ORDER_PACKED'
  AND paid.event_type = 'ORDER_PAID';

CREATE TYPE "WhatsAppEventType_new" AS ENUM (
  'ORDER_CONFIRMATION',
  'ORDER_CONFIRMED',
  'ORDER_SHIPPED',
  'ORDER_DELIVERED',
  'ORDER_CANCELLED',
  'ORDER_RETURNED'
);

ALTER TABLE "whatsapp_notifications"
  ALTER COLUMN "event_type" TYPE "WhatsAppEventType_new"
  USING (
    CASE "event_type"::text
      WHEN 'ORDER_PAID' THEN 'ORDER_CONFIRMED'::"WhatsAppEventType_new"
      WHEN 'ORDER_PACKED' THEN 'ORDER_CONFIRMED'::"WhatsAppEventType_new"
      ELSE "event_type"::text::"WhatsAppEventType_new"
    END
  );

DROP TYPE "WhatsAppEventType";

ALTER TYPE "WhatsAppEventType_new" RENAME TO "WhatsAppEventType";
