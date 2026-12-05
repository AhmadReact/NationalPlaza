import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CollectionClient } from "@/app/categories/[slug]/collection-client";
import {
  fetchStoreCategoryBySlug,
  fetchStoreCategoryFilters,
  fetchStoreProducts,
} from "@/app/store/storefrontServer";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { JsonLd } from "@/components/json-ld";
import {
  COLLECTION_PAGE_SIZE,
  catalogStateToApiParams,
  hasActiveCatalogFilters,
  parseNextSearchParams,
} from "@/lib/catalog-query";
import {
  buildBreadcrumbJsonLd,
  buildCategoryJsonLd,
  categoryMetaDescription,
  getSiteUrl,
  indexFollowRobots,
  noIndexFollowRobots,
  noIndexRobots,
} from "@/lib/seo";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({
  params,
  searchParams,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const category = await fetchStoreCategoryBySlug(slug);

  if (!category) {
    return {
      title: "Category Not Found",
      robots: noIndexRobots,
    };
  }

  const state = parseNextSearchParams(await searchParams);
  const filtered = hasActiveCatalogFilters(state);
  const description = categoryMetaDescription(
    category.name,
    category.description,
  );
  const canonical =
    !filtered && state.page > 1
      ? `/categories/${category.slug}?page=${state.page}`
      : `/categories/${category.slug}`;
  const title =
    !filtered && state.page > 1
      ? `${category.name} in Pakistan, page ${state.page}`
      : `${category.name} in Pakistan`;

  return {
    title,
    description,
    alternates: { canonical },
    robots: filtered ? noIndexFollowRobots : indexFollowRobots,
    openGraph: {
      type: "website",
      title,
      description,
      url: canonical,
      ...(category.image
        ? { images: [{ url: category.image, alt: category.name }] }
        : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(category.image ? { images: [category.image] } : {}),
    },
  };
}

export default async function CategoryCollectionPage({
  params,
  searchParams,
}: PageProps) {
  const { slug } = await params;
  const state = parseNextSearchParams(await searchParams);
  const filterQuery = catalogStateToApiParams(state, { status: "ACTIVE" });
  const filterParams = {
    status: "ACTIVE" as const,
    brandId: filterQuery.brandId,
    inStock: filterQuery.inStock,
    attrs: filterQuery.attrs,
  };

  const categoryPromise = fetchStoreCategoryBySlug(slug);
  const filtersPromise = fetchStoreCategoryFilters(slug, filterParams).catch(
    () => null,
  );
  const category = await categoryPromise;

  if (!category) {
    notFound();
  }

  const [filters, productsResult] = await Promise.all([
    filtersPromise,
    fetchStoreProducts(
      catalogStateToApiParams(state, {
        categoryId: category.id,
        status: "ACTIVE",
        limit: COLLECTION_PAGE_SIZE,
      }),
    ).catch(() => null),
  ]);

  const origin = getSiteUrl();
  const filtered = hasActiveCatalogFilters(state);
  const indexableCollection = !filtered;
  const listedProducts = productsResult?.data ?? [];

  return (
    <>
      {indexableCollection && listedProducts.length > 0 ? (
        <JsonLd
          data={buildCategoryJsonLd(
            origin,
            category,
            listedProducts,
            productsResult?.meta?.total,
            state.page,
            COLLECTION_PAGE_SIZE,
          )}
        />
      ) : null}
      <JsonLd
        data={buildBreadcrumbJsonLd(origin, [
          { name: "Home", path: "/" },
          { name: "Categories", path: "/categories" },
          { name: category.name, path: `/categories/${category.slug}` },
        ])}
      />
      <Header />
      <main className="flex-1">
        <CollectionClient
          slug={slug}
          initialCategory={category}
          initialProducts={productsResult?.data ?? []}
          initialMeta={productsResult?.meta ?? null}
          initialFilters={filters}
          initialState={state}
        />
      </main>
      <Footer />
    </>
  );
}
