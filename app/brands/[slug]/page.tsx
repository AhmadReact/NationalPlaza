import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  fetchStoreBrandBySlug,
  fetchStoreProducts,
} from "@/app/store/storefrontServer";
import { toCardProduct } from "@/app/store/customerAPI";
import { CollectionPagination } from "@/components/collection-pagination";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { JsonLd } from "@/components/json-ld";
import { ProductCard } from "@/components/product-card";
import {
  COLLECTION_PAGE_SIZE,
  hasActiveCatalogFilters,
  parseNextSearchParams,
} from "@/lib/catalog-query";
import {
  buildBreadcrumbJsonLd,
  categoryMetaDescription,
  getSiteUrl,
  indexFollowRobots,
  noIndexFollowRobots,
  noIndexRobots,
  toPlainText,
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
  const brand = await fetchStoreBrandBySlug(slug);
  if (!brand) {
    return { title: "Brand Not Found", robots: noIndexRobots };
  }

  const state = parseNextSearchParams(await searchParams);
  const filtered = hasActiveCatalogFilters(state);
  const description =
    toPlainText(brand.description ?? "") ||
    categoryMetaDescription(brand.name, `${brand.name} appliances`);
  const canonical =
    !filtered && state.page > 1
      ? `/brands/${brand.slug}?page=${state.page}`
      : `/brands/${brand.slug}`;
  const title =
    !filtered && state.page > 1
      ? `${brand.name} appliances in Pakistan, page ${state.page}`
      : `${brand.name} appliances in Pakistan`;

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
      ...(brand.logo ? { images: [{ url: brand.logo, alt: brand.name }] } : {}),
    },
  };
}

export default async function BrandPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const state = parseNextSearchParams(await searchParams);
  const brand = await fetchStoreBrandBySlug(slug);
  if (!brand) notFound();

  const filtered = hasActiveCatalogFilters(state);
  const page = filtered ? 1 : state.page;
  const productsResult = await fetchStoreProducts({
    brandId: brand.id,
    status: "ACTIVE",
    page,
    limit: COLLECTION_PAGE_SIZE,
  }).catch(() => null);
  const products = productsResult?.data ?? [];
  const totalPages = productsResult?.meta?.totalPages ?? 1;
  const origin = getSiteUrl();
  const description =
    toPlainText(brand.description ?? "") ||
    `Shop ${brand.name} home appliances at National Electronics.`;

  return (
    <>
      {products.length > 0 ? (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: brand.name,
            description,
            url:
              page > 1
                ? `${origin}/brands/${brand.slug}?page=${page}`
                : `${origin}/brands/${brand.slug}`,
            isPartOf: { "@id": `${origin}/#website` },
            mainEntity: {
              "@type": "ItemList",
              numberOfItems: productsResult?.meta?.total ?? products.length,
              itemListElement: products.map((product, index) => ({
                "@type": "ListItem",
                position: (page - 1) * COLLECTION_PAGE_SIZE + index + 1,
                name: product.name,
                url: `${origin}/products/${product.slug || product.id}`,
              })),
            },
          }}
        />
      ) : null}
      <JsonLd
        data={buildBreadcrumbJsonLd(origin, [
          { name: "Home", path: "/" },
          { name: "Brands", path: "/brands" },
          { name: brand.name, path: `/brands/${brand.slug}` },
        ])}
      />
      <Header />
      <main className="flex-1">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:py-10">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-2 text-xs text-slate-500"
          >
            <Link href="/" className="font-medium hover:text-brand-700">
              Home
            </Link>
            <span aria-hidden>/</span>
            <Link href="/brands" className="font-medium hover:text-brand-700">
              Brands
            </Link>
            <span aria-hidden>/</span>
            <span className="font-semibold text-brand-950">{brand.name}</span>
          </nav>
          <h1 className="mt-4 font-display text-2xl font-extrabold tracking-tight text-brand-950 sm:text-3xl">
            {brand.name}
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
            {description}
          </p>
          {products.length === 0 ? (
            <p className="mt-8 rounded-2xl border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500">
              No products from this brand are listed right now.
            </p>
          ) : (
            <>
              <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                {products.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={toCardProduct(product)}
                  />
                ))}
              </div>
              {filtered ? null : (
                <CollectionPagination
                  pathname={`/brands/${brand.slug}`}
                  page={page}
                  totalPages={totalPages}
                />
              )}
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
