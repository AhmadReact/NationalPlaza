import { timingSafeEqual } from "crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function authorized(header: string | null, secret: string): boolean {
  const actual = Buffer.from(header ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

export async function POST(request: Request) {
  const secret = process.env.REVALIDATE_SECRET?.trim();
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: "REVALIDATE_SECRET is not set" },
      { status: 503 },
    );
  }

  if (!authorized(request.headers.get("authorization"), secret)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  let body: { paths?: unknown; tags?: unknown } = {};
  try {
    body = (await request.json()) as { paths?: unknown; tags?: unknown };
  } catch {
    body = {};
  }

  const paths = Array.isArray(body.paths)
    ? body.paths.filter((path): path is string => typeof path === "string").slice(0, 80)
    : [];
  const tags = Array.isArray(body.tags)
    ? body.tags.filter((tag): tag is string => typeof tag === "string").slice(0, 40)
    : ["storefront"];

  for (const path of paths) {
    if (!path.startsWith("/") || path.startsWith("//")) continue;
    revalidatePath(path);
  }
  for (const tag of tags) {
    if (!/^[a-z0-9:_-]{1,80}$/i.test(tag)) continue;
    revalidateTag(tag, "max");
  }

  return NextResponse.json({ ok: true, paths, tags });
}
