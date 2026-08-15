-- Replace enum Role with a roles table, role_permissions, and per-user extra grants.
-- Preserve existing users by backfilling role_id from the current enum value.

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "role_id" UUID NOT NULL,
    "permission" "Permission" NOT NULL,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role_id","permission")
);

-- CreateTable
CREATE TABLE "user_extra_permissions" (
    "user_id" UUID NOT NULL,
    "permission" "Permission" NOT NULL,
    "granted_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_extra_permissions_pkey" PRIMARY KEY ("user_id","permission")
);

-- CreateIndex
CREATE UNIQUE INDEX "roles_slug_key" ON "roles"("slug");

-- CreateIndex
CREATE INDEX "roles_is_default_idx" ON "roles"("is_default");

-- CreateIndex
CREATE UNIQUE INDEX "roles_one_default_idx" ON "roles"("is_default") WHERE "is_default" = true;

-- CreateIndex
CREATE INDEX "user_extra_permissions_granted_by_id_idx" ON "user_extra_permissions"("granted_by_id");

-- Seed system roles (same slugs as the former Role enum)
INSERT INTO "roles" ("id", "slug", "name", "description", "is_system", "is_default", "created_at", "updated_at")
VALUES
    (gen_random_uuid(), 'ADMIN', 'Admin', 'Full access to all resources', true, false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'MANAGER', 'Manager', 'Store operations without user management', true, false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'SALES', 'Sales', 'Catalog, orders, coupons, and inventory', true, false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    (gen_random_uuid(), 'CUSTOMER', 'Customer', 'Storefront customer', true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- Seed role permissions to match the previous in-code matrix
INSERT INTO "role_permissions" ("role_id", "permission")
SELECT r.id, p.permission
FROM "roles" r
CROSS JOIN (VALUES
    ('PRODUCTS'::"Permission"),
    ('ORDERS'::"Permission"),
    ('USERS'::"Permission"),
    ('REPORTS'::"Permission"),
    ('COUPONS'::"Permission"),
    ('REVIEWS'::"Permission"),
    ('INVENTORY'::"Permission"),
    ('NOTIFICATIONS'::"Permission")
) AS p(permission)
WHERE r.slug = 'ADMIN';

INSERT INTO "role_permissions" ("role_id", "permission")
SELECT r.id, p.permission
FROM "roles" r
CROSS JOIN (VALUES
    ('PRODUCTS'::"Permission"),
    ('ORDERS'::"Permission"),
    ('REPORTS'::"Permission"),
    ('COUPONS'::"Permission"),
    ('REVIEWS'::"Permission"),
    ('INVENTORY'::"Permission"),
    ('NOTIFICATIONS'::"Permission")
) AS p(permission)
WHERE r.slug = 'MANAGER';

INSERT INTO "role_permissions" ("role_id", "permission")
SELECT r.id, p.permission
FROM "roles" r
CROSS JOIN (VALUES
    ('PRODUCTS'::"Permission"),
    ('ORDERS'::"Permission"),
    ('REPORTS'::"Permission"),
    ('COUPONS'::"Permission"),
    ('INVENTORY'::"Permission")
) AS p(permission)
WHERE r.slug = 'SALES';

INSERT INTO "role_permissions" ("role_id", "permission")
SELECT r.id, p.permission
FROM "roles" r
CROSS JOIN (VALUES
    ('PRODUCTS'::"Permission"),
    ('ORDERS'::"Permission"),
    ('REVIEWS'::"Permission")
) AS p(permission)
WHERE r.slug = 'CUSTOMER';

-- AddForeignKey (roles first so users.role_id can reference them)
ALTER TABLE "role_permissions"
ADD CONSTRAINT "role_permissions_role_id_fkey"
FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill users.role_id from the enum column
ALTER TABLE "users" ADD COLUMN "role_id" UUID;

UPDATE "users" AS u
SET "role_id" = r.id
FROM "roles" AS r
WHERE r.slug = u.role::text;

ALTER TABLE "users" ALTER COLUMN "role_id" SET NOT NULL;

DROP INDEX "users_role_idx";

ALTER TABLE "users" DROP COLUMN "role";

DROP TYPE "Role";

CREATE INDEX "users_role_id_idx" ON "users"("role_id");

ALTER TABLE "users"
ADD CONSTRAINT "users_role_id_fkey"
FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "user_extra_permissions"
ADD CONSTRAINT "user_extra_permissions_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "user_extra_permissions"
ADD CONSTRAINT "user_extra_permissions_granted_by_id_fkey"
FOREIGN KEY ("granted_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
