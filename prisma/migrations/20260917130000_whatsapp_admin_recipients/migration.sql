-- CreateTable
CREATE TABLE "whatsapp_admin_recipients" (
    "id" UUID NOT NULL,
    "phone_number" TEXT NOT NULL,
    "label" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_admin_recipients_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_admin_recipients_phone_number_key" ON "whatsapp_admin_recipients"("phone_number");

-- CreateIndex
CREATE INDEX "whatsapp_admin_recipients_is_active_idx" ON "whatsapp_admin_recipients"("is_active");

-- Lock staff phones from the Supabase Data API.
-- NestJS/Prisma still has full access as table owner / privileged role.
ALTER TABLE "whatsapp_admin_recipients" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "whatsapp_admin_recipients" FROM anon, authenticated;
