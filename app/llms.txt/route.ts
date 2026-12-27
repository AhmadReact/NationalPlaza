import {
  fetchStoreCategoryTree,
  flattenCategoryTree,
} from "@/app/store/storefrontServer";
import { SITE_DESCRIPTION, SITE_NAME, getSiteUrl } from "@/lib/seo";
import { SOCIAL_LINKS } from "@/lib/social";

export const revalidate = 3600;

export async function GET() {
  const origin = getSiteUrl();
  let categories: { name: string; slug: string }[] = [];

  try {
    categories = flattenCategoryTree(await fetchStoreCategoryTree()).map(
      (category) => ({ name: category.name, slug: category.slug }),
    );
  } catch {
    categories = [];
  }

  const lines = [
    `# ${SITE_NAME}`,
    "",
    `> ${SITE_DESCRIPTION}`,
    "",
    "National Electronics is a home-appliance store at Thana Bazar, Arifwala, Pakistan. It sells air conditioners, refrigerators, air coolers, LED TVs, and other appliances, with paid delivery across Pakistan in 3–5 days.",
    "",
    "## Pages",
    `- [Home](${origin}/): store homepage`,
    `- [Categories](${origin}/categories): all product categories`,
    `- [Brands](${origin}/brands): products grouped by brand`,
    ...categories.map(
      (category) =>
        `- [${category.name}](${origin}/categories/${category.slug})`,
    ),
    `- [Track an order](${origin}/track-order)`,
    `- [FAQs](${origin}/policies/faq)`,
    `- [Return and refund policy](${origin}/policies/refund-policy)`,
    `- [Privacy policy](${origin}/policies/privacy-policy)`,
    `- [Terms of service](${origin}/policies/terms-of-service)`,
    "",
    "## Social",
    ...SOCIAL_LINKS.map((link) => `- [${link.label}](${link.href})`),
    "",
    `Product pages are listed in ${origin}/sitemap.xml.`,
    "",
  ];

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}
