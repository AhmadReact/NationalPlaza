"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type {
  Category,
  CategoryFiltersData,
} from "@/app/admin/(panel)/categories/store/categoryAPI";
import {
  resolveCategoryFiltersId,
  useGetStoreCategoryBySlugQuery,
  useGetStoreCategoryFiltersQuery,
  type PaginationMeta,
  type StoreProduct,
} from "@/app/store/customerAPI";
import { CollectionFilters } from "@/components/collection-filters";
import { CollectionPagination } from "@/components/collection-pagination";
import { CategoryBanners } from "@/components/storefront-banners";
import { ProductCardSkeleton } from "@/components/product-card";
import {
  InfiniteProductGrid,
  InfiniteScrollSentinel,
  useInfiniteStoreProducts,
} from "@/components/infinite-products";
import { getFetchErrorMessage } from "@/lib/api/errorMessage";
import { categoryMetaDescription, toPlainText } from "@/lib/seo";
import {
  catalogStateToApiParams,
  catalogStateToSearchParams,
  catalogStatesEqual,
  COLLECTION_PAGE_SIZE,
  emptyCatalogQueryState,
  activeCatalogFilterCount,
  parseCatalogSearchParams,
  type CatalogQueryState,
} from "@/lib/catalog-query";

export type CollectionClientProps = {
  slug: string;
  initialCategory: Category;
  initialProducts: StoreProduct[];
  initialMeta: PaginationMeta | null;
  initialFilters: CategoryFiltersData | null;
  initialState: CatalogQueryState;
};

export function CollectionClient(props: CollectionClientProps) {
  return (
    <Suspense
      fallback={
        <CollectionView {...props} state={props.initialState} />
      }
    >
      <CollectionWithSearchParams {...props} />
    </Suspense>
  );
}

function CollectionWithSearchParams(props: CollectionClientProps) {
  const searchParams = useSearchParams();
  const state = useMemo(
    () => parseCatalogSearchParams(searchParams),
    [searchParams],
  );

  return <CollectionView {...props} state={state} />;
}

function CollectionView({
  slug,
  initialCategory,
  initialProducts,
  initialMeta,
  initialFilters,
  initialState,
  state,
}: CollectionClientProps & { state: CatalogQueryState }) {
  const router = useRouter();
  const pathname = usePathname();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const useServerSnapshot = catalogStatesEqual(state, initialState);

  const {
    data: categoryResult,
    isLoading: categoryLoading,
    isError: categoryError,
    error: categoryErr,
  } = useGetStoreCategoryBySlugQuery(slug);

  const category = categoryResult?.data ?? initialCategory;
  const filterQuery = catalogStateToApiParams(state, { status: "ACTIVE" });

  const {
    data: filtersResult,
  } = useGetStoreCategoryFiltersQuery(
    {
      slug,
      status: "ACTIVE",
      brandId: filterQuery.brandId,
      inStock: filterQuery.inStock,
      attrs: filterQuery.attrs,
    },
    { skip: !category },
  );

  const filtersData =
    filtersResult?.data ?? (useServerSnapshot ? initialFilters : null);
  const categoryId = resolveCategoryFiltersId(filtersData) ?? category?.id;

  const {
    cards,
    meta,
    hasMore,
    loadingMore,
    loadError,
    loadMore,
    isLoading: productsLoading,
    isFetching: productsFetching,
    isError: productsError,
    error: productsErr,
  } = useInfiniteStoreProducts({
    params: catalogStateToApiParams(state, {
      categoryId,
      status: "ACTIVE",
      limit: COLLECTION_PAGE_SIZE,
    }),
    skip: !categoryId,
    initialProducts,
    initialMeta,
    useInitial: useServerSnapshot,
  });

  function applyState(next: CatalogQueryState) {
    const query = catalogStateToSearchParams({ ...next, page: 1 }).toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  if (!category) {
    if (categoryLoading) {
      return <CollectionSkeleton />;
    }

    if (categoryError) {
      return (
        <div className="mx-auto max-w-7xl px-4 py-16">
          <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-6 text-sm text-red-700">
            {getFetchErrorMessage(
              categoryErr as {
                status?: number | string;
                data?: unknown;
                error?: string;
              },
              "Category not found.",
            )}
          </p>
        </div>
      );
    }

    return null;
  }

  const filters = filtersData?.filters ?? [];
  const hasFilters = filters.length > 0 || Boolean(filtersData?.price);
  const showProductSkeleton =
    productsLoading &&
    cards.length === 0 &&
    !(useServerSnapshot && initialMeta != null);
  const replacing = productsFetching && !loadingMore;
  const activeFilterCount = activeCatalogFilterCount(state);
  const filtersActive = activeFilterCount > 0;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 pb-24 sm:py-10 lg:pb-10">
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-2 text-xs text-slate-500"
      >
        <Link href="/" className="font-medium hover:text-brand-700">
          Home
        </Link>
        <span aria-hidden>/</span>
        <Link href="/categories" className="font-medium hover:text-brand-700">
          Categories
        </Link>
        <span aria-hidden>/</span>
        <span className="font-semibold text-brand-950">{category.name}</span>
      </nav>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-brand-950 sm:text-3xl">
            {category.name}
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
            {toPlainText(category.description ?? "") ||
              categoryMetaDescription(category.name)}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {meta
              ? `${meta.total} product${meta.total === 1 ? "" : "s"}`
              : "Shop this collection"}
          </p>
        </div>
        <div className="hidden items-center gap-2 lg:flex">
          {filtersActive ? (
            <button
              type="button"
              onClick={() => applyState(emptyCatalogQueryState())}
              className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-brand-900 hover:bg-brand-50"
            >
              Clear filters
            </button>
          ) : null}
        </div>
      </div>

      <CategoryBanners categoryId={category.id} />

      <div
        className={`mt-8 grid gap-8 ${
          hasFilters ? "lg:grid-cols-[260px_minmax(0,1fr)]" : ""
        }`}
      >
        {hasFilters ? (
          <aside className="hidden lg:block">
            <div className="sticky top-36 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-display text-base font-bold text-brand-950">
                Filters
              </h2>
              <div className="mt-4">
                <CollectionFilters
                  key={slug}
                  filters={filters}
                  price={filtersData?.price}
                  state={state}
                  onChange={applyState}
                />
              </div>
            </div>
          </aside>
        ) : null}

        <div>
          {productsError ? (
            <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-6 text-sm text-red-700">
              {getFetchErrorMessage(
                productsErr as {
                  status?: number | string;
                  data?: unknown;
                  error?: string;
                },
                "Failed to load products.",
              )}
            </p>
          ) : showProductSkeleton ? (
            <ProductGridSkeleton />
          ) : cards.length === 0 ? (
            <p className="rounded-2xl border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500">
              No products match these filters.
            </p>
          ) : (
            <>
              <InfiniteProductGrid cards={cards} replacing={replacing} />
              <InfiniteScrollSentinel
                hasMore={hasMore}
                loading={loadingMore}
                error={loadError}
                onLoadMore={loadMore}
              />
              {filtersActive ? null : (
                <CollectionPagination
                  pathname={pathname}
                  page={state.page}
                  totalPages={meta?.totalPages ?? 1}
                />
              )}
            </>
          )}
        </div>
      </div>

      {hasFilters && !filtersOpen ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(1.75rem,calc(env(safe-area-inset-bottom)+0.75rem))] lg:hidden">
          <div className="pointer-events-auto flex max-w-full items-center overflow-hidden rounded-full bg-brand-950 text-white shadow-xl shadow-brand-950/30 ring-1 ring-gold-400/90">
            <button
              type="button"
              aria-expanded={false}
              aria-haspopup="dialog"
              aria-controls="mobile-collection-filters"
              onClick={() => setFiltersOpen(true)}
              className="flex min-h-12 items-center gap-2.5 px-5 py-2.5 text-left"
            >
              <FilterSlidersIcon className="size-4 shrink-0 text-gold-400" />
              <span className="font-display text-sm font-semibold">
                {filtersActive
                  ? `${activeFilterCount} filter${activeFilterCount === 1 ? "" : "s"} on`
                  : "Filter products"}
              </span>
            </button>
            {filtersActive ? (
              <>
                <span className="h-6 w-px shrink-0 bg-white/20" aria-hidden />
                <button
                  type="button"
                  aria-label="Clear all filters"
                  onClick={() => applyState(emptyCatalogQueryState())}
                  className="grid size-12 shrink-0 place-items-center text-gold-300 hover:text-gold-200"
                >
                  <CloseIcon className="size-4" />
                </button>
              </>
            ) : null}
          </div>
        </div>
      ) : null}

      {filtersOpen && hasFilters ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close filters"
            className="absolute inset-0 bg-brand-950/50"
            onClick={() => setFiltersOpen(false)}
          />
          <div
            id="mobile-collection-filters"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-filters-title"
            className="absolute inset-x-0 bottom-0 flex max-h-[88vh] flex-col rounded-t-3xl bg-white shadow-2xl"
          >
            <div className="shrink-0 px-5 pt-3">
              <div
                className="mx-auto h-1.5 w-12 rounded-full bg-slate-200"
                aria-hidden
              />
              <div className="mt-4 flex items-start justify-between gap-3">
                <div>
                  <h2
                    id="mobile-filters-title"
                    className="font-display text-lg font-bold text-brand-950"
                  >
                    Refine results
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-500">
                    {meta
                      ? `${meta.total} product${meta.total === 1 ? "" : "s"}`
                      : "Narrow by brand, price, and specs"}
                    {filtersActive
                      ? ` · ${activeFilterCount} selected`
                      : ""}
                  </p>
                </div>
                {filtersActive ? (
                  <button
                    type="button"
                    onClick={() => applyState(emptyCatalogQueryState())}
                    className="shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold text-brand-800 hover:bg-brand-50"
                  >
                    Reset
                  </button>
                ) : null}
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
              <CollectionFilters
                key={`${slug}-mobile`}
                filters={filters}
                price={filtersData?.price}
                state={state}
                onChange={(next) => {
                  applyState(next);
                }}
              />
            </div>
            <div className="shrink-0 border-t border-slate-200 bg-white px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="w-full rounded-full bg-brand-900 px-4 py-3.5 text-sm font-semibold text-white hover:bg-brand-800"
              >
                {meta
                  ? `See ${meta.total} product${meta.total === 1 ? "" : "s"}`
                  : "See products"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function FilterSlidersIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M4 8h16" />
      <circle cx="8" cy="8" r="2.25" fill="currentColor" stroke="none" />
      <path d="M4 16h16" />
      <circle cx="16" cy="16" r="2.25" fill="currentColor" stroke="none" />
    </svg>
  );
}

function CloseIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

function CollectionSkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:py-10">
      <div className="h-3 w-40 animate-pulse rounded bg-slate-200" />
      <div className="mt-4 h-8 w-56 animate-pulse rounded bg-slate-200" />
      <div className="mt-2 h-4 w-32 animate-pulse rounded bg-slate-200" />
      <div className="mt-8 grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
        <div className="hidden min-h-112 animate-pulse rounded-2xl border border-slate-200 bg-slate-100 lg:block" />
        <ProductGridSkeleton />
      </div>
    </div>
  );
}

function ProductGridSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-3">
      {Array.from({ length: 6 }).map((_, index) => (
        <ProductCardSkeleton key={index} />
      ))}
    </div>
  );
}
