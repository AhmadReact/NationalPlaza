-- Lock push_devices from the Supabase Data API.
-- Device tokens are credentials; this table is only accessed by NestJS/Prisma
-- (postgres / service_role bypass RLS as table owner / privileged role).
-- No policies for anon/authenticated: default-deny while RLS is enabled.

ALTER TABLE "push_devices" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "push_devices" FROM anon, authenticated;
