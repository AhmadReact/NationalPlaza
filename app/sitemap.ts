import type { MetadataRoute } from "next";
import {
  fetchAllActiveBrands,
  fetchAllActiveStoreProducts,
  fetchStoreCategoryTree,
  flattenCategoryTree,
} from "@/app/store/storefrontServer";
import { absoluteAssetUrl, getSiteUrl } from "@/lib/seo";

export const revalidate = 3600;

const SITEMAP_IDS = ["products", "categories", "brands", "pages"] as const;
type SitemapId = (typeof SITEMAP_IDS)[number];

export async function generateSitemaps() {
  return SITEMAP_IDS.map((id) => ({ id }));
}

function parseSitemapDate(value?: string | null): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

async function productSitemap(origin: string): Promise<MetadataRoute.Sitemap> {
  try {
    const products = await fetchAllActiveStoreProducts();
    return products.map((product) => ({
      url: `${origin}/products/${product.slug || product.id}`,
      lastModified: parseSitemapDate(product.updatedAt),
      changeFrequency: "weekly" as const,
      priority: 0.9,
      images: product.thumbnail?.url
        ? [absoluteAssetUrl(origin, product.thumbnail.url)]
        : undefined,
    }));
  } catch {
    return [];
  }
}

async function categorySitemap(origin: string): Promise<MetadataRoute.Sitemap> {
  try {
    const categories = flattenCategoryTree(await fetchStoreCategoryTree());
    return categories.map((category) => ({
      url: `${origin}/categories/${category.slug}`,
      lastModified: parseSitemapDate(category.updatedAt),
      changeFrequency: "daily" as const,
      priority: 0.8,
    }));
  } catch {
    return [];
  }
}

async function brandSitemap(origin: string): Promise<MetadataRoute.Sitemap> {
  try {
    const brands = await fetchAllActiveBrands();
    return brands.map((brand) => ({
      url: `${origin}/brands/${brand.slug}`,
      lastModified: parseSitemapDate(brand.updatedAt),
      changeFrequency: "weekly" as const,
      priority: 0.6,
    }));
  } catch {
    return [];
  }
}

function pageSitemap(origin: string): MetadataRoute.Sitemap {
  return [
    { url: origin, changeFrequency: "daily", priority: 1 },
    { url: `${origin}/categories`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${origin}/brands`, changeFrequency: "weekly", priority: 0.6 },
    { url: `${origin}/policies/faq`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${origin}/track-order`, changeFrequency: "yearly", priority: 0.4 },
    {
      url: `${origin}/policies/privacy-policy`,
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${origin}/policies/terms-of-service`,
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${origin}/policies/refund-policy`,
      changeFrequency: "yearly",
      priority: 0.3,
    },
  ];
}

export default async function sitemap(props: {
  id: Promise<string> | string;
}): Promise<MetadataRoute.Sitemap> {
  const id = (typeof props.id === "string"
    ? props.id
    : await props.id) as SitemapId;
  const origin = getSiteUrl();

  if (id === "products") return productSitemap(origin);
  if (id === "categories") return categorySitemap(origin);
  if (id === "brands") return brandSitemap(origin);
  return pageSitemap(origin);
}
