import { getSiteUrl } from "@/lib/seo";

export const revalidate = 3600;

const SITEMAPS = ["products", "categories", "brands", "pages"] as const;

export function GET() {
  const origin = getSiteUrl();
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${SITEMAPS.map(
  (id) => `<sitemap><loc>${origin}/sitemap/${id}.xml</loc></sitemap>`,
).join("\n")}
</sitemapindex>
`;

  return new Response(body, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=0, s-maxage=3600",
    },
  });
}
