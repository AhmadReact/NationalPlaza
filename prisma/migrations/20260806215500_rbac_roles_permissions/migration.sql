-- Remap Role enum: USER/ADMIN/MODERATOR → ADMIN/MANAGER/SALES/CUSTOMER
-- and introduce Permission enum for RBAC documentation / future use.

CREATE TYPE "Permission" AS ENUM (
  'PRODUCTS',
  'ORDERS',
  'USERS',
  'REPORTS',
  'COUPONS',
  'REVIEWS'
);

CREATE TYPE "Role_new" AS ENUM ('ADMIN', 'MANAGER', 'SALES', 'CUSTOMER');

ALTER TABLE "users" ALTER COLUMN "role" DROP DEFAULT;

ALTER TABLE "users"
  ALTER COLUMN "role" TYPE "Role_new"
  USING (
    CASE "role"::text
      WHEN 'ADMIN' THEN 'ADMIN'::"Role_new"
      WHEN 'MODERATOR' THEN 'MANAGER'::"Role_new"
      WHEN 'USER' THEN 'CUSTOMER'::"Role_new"
      ELSE 'CUSTOMER'::"Role_new"
    END
  );

DROP TYPE "Role";

ALTER TYPE "Role_new" RENAME TO "Role";

ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'CUSTOMER'::"Role";
