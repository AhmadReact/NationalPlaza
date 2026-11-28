import type { MetadataRoute } from "next";
import {
  fetchAllActiveStoreProducts,
  fetchStoreCategoryTree,
  flattenCategoryTree,
} from "@/app/store/storefrontServer";
import { absoluteAssetUrl, getSiteUrl } from "@/lib/seo";

export const revalidate = 3600;

async function safeProducts() {
  try {
    return await fetchAllActiveStoreProducts();
  } catch {
    return [];
  }
}

async function safeCategories() {
  try {
    return flattenCategoryTree(await fetchStoreCategoryTree());
  } catch {
    return [];
  }
}

function parseSitemapDate(value?: string | null): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = getSiteUrl();
  const [products, categories] = await Promise.all([
    safeProducts(),
    safeCategories(),
  ]);

  const staticPages: MetadataRoute.Sitemap = [
    {
      url: origin,
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: `${origin}/categories`,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${origin}/policies/faq`,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${origin}/track-order`,
      changeFrequency: "yearly",
      priority: 0.4,
    },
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

  const categoryPages: MetadataRoute.Sitemap = categories.map((category) => ({
    url: `${origin}/categories/${category.slug}`,
    lastModified: parseSitemapDate(category.updatedAt),
    changeFrequency: "daily" as const,
    priority: 0.8,
  }));

  const productPages: MetadataRoute.Sitemap = products.map((product) => ({
    url: `${origin}/products/${product.slug || product.id}`,
    lastModified: parseSitemapDate(product.updatedAt),
    changeFrequency: "weekly" as const,
    priority: 0.9,
    images: product.thumbnail?.url
      ? [absoluteAssetUrl(origin, product.thumbnail.url)]
      : undefined,
  }));

  return [...staticPages, ...categoryPages, ...productPages];
}
