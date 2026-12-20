import "server-only";
import { cache } from "react";
import type { Banner } from "@/app/admin/(panel)/banners/store/bannerAPI";
import type {
  Category,
  CategoryFiltersData,
  CategoryTreeNode,
} from "@/app/admin/(panel)/categories/store/categoryAPI";
import type { HomePage } from "@/lib/home";
import type {
  ApiListResponse,
  ApiMutationResponse,
  StoreProduct,
} from "@/app/store/customerAPI";
import { toCatalogQueryString } from "@/lib/catalog-query";
import { getServerApiOrigin } from "@/lib/api/serverOrigin";
import {
  normalizeReview,
  type Review,
  type StorefrontReview,
  type StorefrontReviewFeed,
} from "@/lib/reviews";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function fetchJson<T>(
  path: string,
  tags: string[] = ["catalog"],
): Promise<T | null> {
  const res = await fetch(`${getServerApiOrigin()}/api${path}`, {
    headers: { accept: "application/json" },
    next: { revalidate: 60, tags: ["storefront", ...tags] },
  });

  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Store API ${res.status} for ${path}`);
  }

  return (await res.json()) as T;
}

export type StoreBrand = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logo: string | null;
  status: "ACTIVE" | "INACTIVE";
  updatedAt?: string;
};

export async function fetchStoreProductBySlug(
  slug: string,
): Promise<StoreProduct | null> {
  const json = await fetchJson<ApiMutationResponse<StoreProduct>>(
    `/products/slug/${encodeURIComponent(slug)}`,
    [`product:${slug}`],
  );
  return json?.data ?? null;
}

export async function fetchStoreProductById(
  id: string,
): Promise<StoreProduct | null> {
  const json = await fetchJson<ApiMutationResponse<StoreProduct>>(
    `/products/${encodeURIComponent(id)}`,
  );
  return json?.data ?? null;
}

export async function fetchProductReviewSummary(
  productId: string,
): Promise<{ averageRating: number; totalReviews: number } | null> {
  try {
    const json = await fetchJson<
      ApiMutationResponse<{
        averageRating?: number;
        totalReviews?: number;
        reviewCount?: number;
      }>
    >(`/products/${encodeURIComponent(productId)}/reviews/summary`);
    const data = json?.data;
    if (!data) return null;
    const total = Number(data.totalReviews ?? data.reviewCount ?? 0);
    const average = Number(data.averageRating ?? 0);
    if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(average)) {
      return null;
    }
    return { averageRating: average, totalReviews: total };
  } catch {
    return null;
  }
}

async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  mapper: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;

  async function worker() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await mapper(items[index]);
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    () => worker(),
  );
  await Promise.all(workers);
  return results;
}

async function fetchProductReviews(
  productId: string,
  limit = 10,
): Promise<Review[]> {
  try {
    const json = await fetchJson<ApiListResponse<unknown>>(
      `/products/${encodeURIComponent(productId)}/reviews?page=1&limit=${limit}&sort=newest`,
      [`reviews:${productId}`],
    );
    return (json?.data ?? [])
      .map((item) => normalizeReview(item))
      .filter((item): item is Review => item !== null);
  } catch {
    return [];
  }
}

/** Approved customer reviews from the catalog, newest first. */
export const fetchStorefrontReviews = cache(
  async (limit = 12): Promise<StorefrontReviewFeed> => {
    try {
      const products = await fetchAllActiveStoreProducts();
      const summaries = await mapPool(products, 10, async (product) => ({
        product,
        summary: await fetchProductReviewSummary(product.id),
      }));
      const reviewed = summaries.filter(
        (entry) => entry.summary && entry.summary.totalReviews > 0,
      );

      let totalReviews = 0;
      let ratingSum = 0;
      for (const entry of reviewed) {
        const total = entry.summary?.totalReviews ?? 0;
        const average = entry.summary?.averageRating ?? 0;
        totalReviews += total;
        ratingSum += average * total;
      }

      const lists = await mapPool(reviewed, 8, async ({ product }) => {
        const reviews = await fetchProductReviews(product.id, Math.max(limit, 10));
        const productImageUrl =
          product.thumbnail?.url ?? product.images?.[0]?.url ?? null;
        const productImageAlt =
          product.thumbnail?.alt || product.images?.[0]?.alt || product.name;

        return reviews.map(
          (review): StorefrontReview => ({
            ...review,
            productName: product.name,
            productSlug: product.slug,
            productHref: `/products/${product.slug || product.id}`,
            productImageUrl,
            productImageAlt,
          }),
        );
      });

      const reviews = lists
        .flat()
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        )
        .slice(0, limit);

      return {
        reviews,
        totalReviews,
        averageRating: totalReviews > 0 ? ratingSum / totalReviews : 0,
      };
    } catch {
      return { reviews: [], totalReviews: 0, averageRating: 0 };
    }
  },
);

export function isProductUuid(param: string): boolean {
  return UUID_RE.test(param);
}

/** Resolve a product by slug (preferred) or UUID. */
export const fetchStoreProduct = cache(
  async (param: string): Promise<StoreProduct | null> => {
    const bySlug = await fetchStoreProductBySlug(param);
    if (bySlug) return bySlug;
    if (!UUID_RE.test(param)) return null;
    return fetchStoreProductById(param);
  },
);

export const fetchStoreCategoryBySlug = cache(
  async (slug: string): Promise<Category | null> => {
    const json = await fetchJson<ApiMutationResponse<Category>>(
      `/categories/slug/${encodeURIComponent(slug)}`,
      [`category:${slug}`],
    );
    return json?.data ?? null;
  },
);

export const fetchStoreBrandBySlug = cache(
  async (slug: string): Promise<StoreBrand | null> => {
    const json = await fetchJson<ApiMutationResponse<StoreBrand>>(
      `/brands/slug/${encodeURIComponent(slug)}`,
      [`brand:${slug}`],
    );
    const brand = json?.data ?? null;
    if (!brand || brand.status !== "ACTIVE") return null;
    return brand;
  },
);

export async function fetchStoreCategoryFilters(
  slug: string,
  params: Omit<Parameters<typeof toCatalogQueryString>[0], "search"> = {},
): Promise<CategoryFiltersData | null> {
  const json = await fetchJson<ApiMutationResponse<CategoryFiltersData>>(
    `/categories/slug/${encodeURIComponent(slug)}/filters${toCatalogQueryString(params)}`,
  );
  const data = json?.data;
  if (!data) return null;

  return {
    id: data.id,
    name: data.name,
    slug: data.slug,
    category: data.category,
    filters: Array.isArray(data.filters) ? data.filters : [],
    price: data.price,
  };
}

export async function fetchStoreProducts(
  params: Parameters<typeof toCatalogQueryString>[0],
): Promise<ApiListResponse<StoreProduct> | null> {
  return fetchJson<ApiListResponse<StoreProduct>>(
    `/products${toCatalogQueryString(params)}`,
  );
}

export const fetchStoreBanners = cache(
  async (placement: string): Promise<Banner[]> => {
    const json = await fetchJson<ApiListResponse<Banner>>(
      `/banners?placement=${encodeURIComponent(placement)}`,
    );
    return (json?.data ?? []).filter((banner) => banner.imageUrl);
  },
);

export const fetchHomePage = cache(async (): Promise<HomePage | null> => {
  const json = await fetchJson<ApiMutationResponse<HomePage>>("/home");
  return json?.data ?? null;
});

export const fetchStoreCategoryTree = cache(
  async (): Promise<CategoryTreeNode[]> => {
    const json = await fetchJson<ApiMutationResponse<CategoryTreeNode[]>>(
      "/categories/tree",
    );
    return json?.data ?? [];
  },
);

export function flattenCategoryTree(
  nodes: CategoryTreeNode[],
): CategoryTreeNode[] {
  const result: CategoryTreeNode[] = [];
  const walk = (list: CategoryTreeNode[]) => {
    for (const node of list) {
      if (node.isActive === false) continue;
      result.push(node);
      if (node.children?.length) walk(node.children);
    }
  };
  walk(nodes);
  return result;
}

export async function fetchAllActiveStoreProducts(): Promise<StoreProduct[]> {
  const limit = 100;
  const first = await fetchJson<ApiListResponse<StoreProduct>>(
    `/products${toCatalogQueryString({ page: 1, limit, status: "ACTIVE" })}`,
  );

  if (!first?.data) return [];

  const products = [...first.data];
  const totalPages = Math.min(first.meta?.totalPages ?? 1, 50);

  for (let page = 2; page <= totalPages; page++) {
    const next = await fetchJson<ApiListResponse<StoreProduct>>(
      `/products${toCatalogQueryString({ page, limit, status: "ACTIVE" })}`,
    );
    if (next?.data?.length) products.push(...next.data);
  }

  return products.filter((product) => product.status === "ACTIVE");
}

export async function fetchAllActiveBrands(): Promise<StoreBrand[]> {
  const limit = 100;
  const brands: StoreBrand[] = [];

  for (let page = 1; page <= 20; page++) {
    const json = await fetchJson<ApiListResponse<StoreBrand>>(
      `/brands?status=ACTIVE&page=${page}&limit=${limit}`,
      ["brand"],
    );
    const rows = (json?.data ?? []).filter((brand) => brand.status === "ACTIVE");
    brands.push(...rows);
    if (!json?.meta?.hasNextPage || rows.length === 0) break;
  }

  return brands;
}

export async function fetchRelatedStoreProducts(
  categoryId: string,
  excludeId: string,
  limit = 4,
): Promise<StoreProduct[]> {
  if (!categoryId) return [];

  const json = await fetchJson<ApiListResponse<StoreProduct>>(
    `/products${toCatalogQueryString({
      page: 1,
      limit: limit + 4,
      categoryId,
      status: "ACTIVE",
    })}`,
  );

  return (json?.data ?? [])
    .filter((p) => p.id !== excludeId)
    .slice(0, limit);
}
