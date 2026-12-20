import type { StoreProduct } from "@/app/store/customerAPI";
import { getProductSearchContent } from "@/lib/product-search-content";
import { SOCIAL_PROFILE_URLS } from "@/lib/social";

export const SITE_NAME = "National Electronics";
export const SITE_TAGLINE =
  "Pakistan's Trusted Electronics Store Since 1946";
export const SITE_TITLE = `${SITE_NAME} | Home Appliances in Pakistan`;
export const SITE_DESCRIPTION =
  "Shop air conditioners, refrigerators, air coolers, and LED TVs at National Electronics in Arifwala. Paid delivery across Punjab since 1946.";
export const SITE_EMAIL = "info@nationaleshop.com";
export const SITE_PHONE = "+92-334-4376840";

const DEFAULT_SITE_URL = "https://nationaleshop.com";

export function getSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL ?? DEFAULT_SITE_URL;
  return raw.replace(/\/$/, "");
}

export function toPlainText(value: string): string {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function truncateText(value: string, max = 160): string {
  const text = toPlainText(value);
  if (text.length <= max) return text;
  const sliced = text.slice(0, max - 1);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

export const indexFollowRobots = {
  index: true,
  follow: true,
  googleBot: {
    index: true,
    follow: true,
    "max-image-preview": "large" as const,
    "max-snippet": -1,
    "max-video-preview": -1,
  },
};

export const noIndexRobots = {
  index: false,
  follow: false,
};

export const noIndexFollowRobots = {
  index: false,
  follow: true,
};

export function buildSiteGraphJsonLd(origin: string) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": ["ElectronicsStore", "Organization"],
        "@id": `${origin}/#organization`,
        name: SITE_NAME,
        url: origin,
        logo: `${origin}/logo.png`,
        image: `${origin}/logo.png`,
        email: SITE_EMAIL,
        telephone: SITE_PHONE,
        foundingDate: "1946",
        sameAs: SOCIAL_PROFILE_URLS,
        contactPoint: {
          "@type": "ContactPoint",
          telephone: SITE_PHONE,
          email: SITE_EMAIL,
          contactType: "customer service",
          areaServed: "PK",
          availableLanguage: "English",
        },
        currenciesAccepted: "PKR",
        paymentAccepted: "Cash, Credit Card, Bank Transfer",
        address: {
          "@type": "PostalAddress",
          streetAddress: "Thana Bazar",
          addressLocality: "Arifwala",
          addressCountry: "PK",
        },
        areaServed: {
          "@type": "AdministrativeArea",
          name: "Punjab",
          containedInPlace: {
            "@type": "Country",
            name: "Pakistan",
          },
        },
      },
      {
        "@type": "WebSite",
        "@id": `${origin}/#website`,
        name: SITE_NAME,
        url: origin,
        inLanguage: "en-PK",
        description: SITE_DESCRIPTION,
        publisher: { "@id": `${origin}/#organization` },
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${origin}/search?q={search_term_string}`,
          },
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };
}

export function buildBreadcrumbJsonLd(
  origin: string,
  items: { name: string; path: string }[],
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.path.startsWith("http")
        ? item.path
        : `${origin}${item.path === "/" ? "" : item.path}`,
    })),
  };
}

export function absoluteAssetUrl(origin: string, url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("//")) return `https:${url}`;
  return `${origin}${url.startsWith("/") ? url : `/${url}`}`;
}

export function productCanonicalPath(product: StoreProduct): string {
  return `/products/${product.slug || product.id}`;
}

export function productDocumentTitle(product: StoreProduct): string {
  const tuned = getProductSearchContent(product);
  if (tuned) return tuned.documentTitle;

  const brand = product.brand?.name?.trim();
  const name = product.name.trim();
  const labeled =
    brand && !name.toLowerCase().includes(brand.toLowerCase())
      ? `${brand} ${name}`
      : name;
  const suffix = ` | ${SITE_NAME}`;
  const withPrice = `${labeled} Price in Pakistan`;
  if (withPrice.length + suffix.length <= 60) return `${withPrice}${suffix}`;
  if (labeled.length + suffix.length <= 60) return `${labeled}${suffix}`;
  return truncateText(labeled, 60);
}

export function categoryMetaDescription(name: string, description?: string | null) {
  const fromApi = toPlainText(description ?? "");
  if (fromApi) return truncateText(fromApi, 160);
  return truncateText(
    `Shop ${name} at ${SITE_NAME} in Arifwala. Genuine branded products, paid delivery across Punjab, and cash on delivery.`,
    160,
  );
}

export function productMetaDescription(product: StoreProduct): string {
  const tuned = getProductSearchContent(product);
  if (tuned) return truncateText(tuned.metaDescription, 160);

  const fromApi = toPlainText(product.description ?? "");
  if (fromApi) return truncateText(fromApi, 160);

  const brand = product.brand?.name;
  const category = product.category?.name;
  const label = [brand, category].filter(Boolean).join(" ");
  return truncateText(
    `Buy ${product.name} in Pakistan at ${SITE_NAME}.${label ? ` ${label}` : ""} with delivery across Punjab, cash on delivery, and official warranty.`,
    160,
  );
}

function productOfferPrices(product: StoreProduct): {
  active: number | null;
  list: number | null;
} {
  const hasSale =
    product.salePrice !== null &&
    product.salePrice !== undefined &&
    product.salePrice < product.price;
  const active = hasSale ? product.salePrice : product.price;
  if (!active) return { active: null, list: null };
  return { active, list: hasSale ? product.price : null };
}

function schemaMoney(value: number): string {
  return Number(value).toFixed(2);
}

function productImageUrls(origin: string, product: StoreProduct): string[] {
  const images = [...(product.images ?? [])].sort(
    (a, b) => a.sortOrder - b.sortOrder,
  );
  const urls = images
    .map((image) => image.url)
    .filter(Boolean)
    .map((url) => absoluteAssetUrl(origin, url));
  if (urls.length > 0) return urls;
  return product.thumbnail?.url
    ? [absoluteAssetUrl(origin, product.thumbnail.url)]
    : [];
}

export function merchantGtin(
  barcode: string | null | undefined,
): string | null {
  if (!barcode) return null;
  const compact = barcode.trim().replace(/[\s-]/g, "");
  if (!/^\d+$/.test(compact)) return null;
  if (
    compact.length === 8 ||
    compact.length === 12 ||
    compact.length === 13 ||
    compact.length === 14
  ) {
    return compact;
  }
  return null;
}

function productGtin(barcode: string | null | undefined): Record<string, string> {
  const compact = merchantGtin(barcode);
  if (!compact) return {};
  if (compact.length === 8) return { gtin8: compact };
  if (compact.length === 12) return { gtin12: compact };
  if (compact.length === 13) return { gtin13: compact };
  return { gtin14: compact };
}

export function buildProductJsonLd(
  origin: string,
  product: StoreProduct,
  reviewSummary?: { averageRating: number; totalReviews: number } | null,
) {
  const prices = productOfferPrices(product);
  const url = `${origin}${productCanonicalPath(product)}`;
  const images = productImageUrls(origin, product);
  const totalReviews = reviewSummary?.totalReviews ?? 0;
  const averageRating = reviewSummary?.averageRating ?? 0;
  const tuned = getProductSearchContent(product);

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: tuned?.searchName ?? product.name,
    description: tuned
      ? toPlainText(tuned.intro.join(" "))
      : productMetaDescription(product),
    sku: product.sku || undefined,
    ...productGtin(product.barcode),
    image: images.length > 0 ? images : undefined,
    brand: product.brand?.name
      ? { "@type": "Brand", name: product.brand.name }
      : undefined,
    category: tuned?.category || product.category?.name || undefined,
    additionalProperty: tuned
      ? tuned.specs.map(([name, value]) => ({
          "@type": "PropertyValue",
          name,
          value,
        }))
      : undefined,
    url,
    aggregateRating:
      totalReviews > 0 && Number.isFinite(averageRating)
        ? {
            "@type": "AggregateRating",
            ratingValue: Number(averageRating).toFixed(1),
            reviewCount: totalReviews,
            bestRating: 5,
            worstRating: 1,
          }
        : undefined,
    offers: prices.active
      ? {
          "@type": "Offer",
          url,
          priceCurrency: "PKR",
          price: schemaMoney(prices.active),
          availability:
            product.stock > 0
              ? "https://schema.org/InStock"
              : "https://schema.org/OutOfStock",
          itemCondition: "https://schema.org/NewCondition",
          areaServed: {
            "@type": "Country",
            name: "Pakistan",
          },
          eligibleRegion: {
            "@type": "Country",
            name: "PK",
          },
          seller: {
            "@type": "Organization",
            name: SITE_NAME,
            url: origin,
            address: {
              "@type": "PostalAddress",
              streetAddress: "Thana Bazar",
              addressLocality: "Arifwala",
              addressRegion: "Punjab",
              addressCountry: "PK",
            },
          },
          hasMerchantReturnPolicy: {
            "@type": "MerchantReturnPolicy",
            applicableCountry: "PK",
            returnPolicyCategory:
              "https://schema.org/MerchantReturnFiniteReturnWindow",
            merchantReturnDays: 14,
            returnMethod: "https://schema.org/ReturnByMail",
            returnFees: "https://schema.org/ReturnFeesCustomerResponsibility",
            refundType: "https://schema.org/ExchangeRefund",
            merchantReturnLink: `${origin}/policies/refund-policy`,
          },
          priceSpecification: prices.list
            ? {
                "@type": "UnitPriceSpecification",
                priceType: "https://schema.org/StrikethroughPrice",
                price: schemaMoney(prices.list),
                priceCurrency: "PKR",
              }
            : undefined,
        }
      : undefined,
  };
}

export function buildCategoryJsonLd(
  origin: string,
  category: { name: string; slug: string; description?: string | null },
  products: StoreProduct[],
  totalItems?: number,
  page = 1,
  pageSize = products.length || 1,
) {
  const safePage = page > 1 ? page : 1;
  const url =
    safePage > 1
      ? `${origin}/categories/${category.slug}?page=${safePage}`
      : `${origin}/categories/${category.slug}`;
  const start = (safePage - 1) * pageSize;
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name:
      safePage > 1
        ? `${category.name} in Pakistan, page ${safePage}`
        : `${category.name} in Pakistan`,
    description: categoryMetaDescription(category.name, category.description),
    url,
    isPartOf: { "@id": `${origin}/#website` },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: totalItems ?? products.length,
      itemListElement: products.map((product, index) => ({
        "@type": "ListItem",
        position: start + index + 1,
        name: product.name,
        url: `${origin}${productCanonicalPath(product)}`,
      })),
    },
  };
}

export function buildFaqJsonLd(items: { question: string; answer: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}
