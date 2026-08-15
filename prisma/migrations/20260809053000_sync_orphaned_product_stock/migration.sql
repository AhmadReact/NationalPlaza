-- Heal products whose product.stock exceeds sum(warehouse_stocks).
-- This happens when stock was set via the product API after warehouses
-- were introduced, without writing a warehouse_stocks row.

INSERT INTO "warehouse_stocks" (
  "id",
  "warehouse_id",
  "product_id",
  "quantity",
  "created_at",
  "updated_at"
)
SELECT
  gen_random_uuid(),
  w.id,
  p.id,
  p.stock - COALESCE(ws.total_qty, 0),
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "products" p
CROSS JOIN "warehouses" w
LEFT JOIN (
  SELECT product_id, SUM(quantity)::int AS total_qty
  FROM "warehouse_stocks"
  GROUP BY product_id
) ws ON ws.product_id = p.id
WHERE w.is_default = true
  AND w.is_active = true
  AND w.deleted_at IS NULL
  AND p.deleted_at IS NULL
  AND p.stock > COALESCE(ws.total_qty, 0)
ON CONFLICT ("warehouse_id", "product_id")
DO UPDATE SET
  "quantity" = "warehouse_stocks"."quantity" + EXCLUDED."quantity",
  "updated_at" = CURRENT_TIMESTAMP;
