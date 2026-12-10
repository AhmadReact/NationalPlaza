import {
  fetchAllActiveStoreProducts,
} from "@/app/store/storefrontServer";
import { getProductSearchContent } from "@/lib/product-search-content";
import {
  absoluteAssetUrl,
  getSiteUrl,
  merchantGtin,
  productMetaDescription,
  SITE_NAME,
} from "@/lib/seo";
import type { StoreProduct } from "@/app/store/customerAPI";

export const revalidate = 3600;

function xml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function money(product: StoreProduct): string | null {
  const sale =
    product.salePrice !== null &&
    product.salePrice !== undefined &&
    product.salePrice > 0 &&
    product.salePrice < product.price
      ? product.salePrice
      : null;
  const amount = sale ?? product.price;
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return `${amount.toFixed(2)} PKR`;
}

function itemXml(origin: string, product: StoreProduct): string | null {
  const price = money(product);
  const image = product.thumbnail?.url || product.images?.[0]?.url;
  if (!price || !image) return null;
  const id = product.sku?.trim() || product.id;
  const link = `${origin}/products/${product.slug || product.id}`;
  const gtin = merchantGtin(product.barcode);
  const brand = product.brand?.name?.trim();
  const tuned = getProductSearchContent(product);
  return [
    "<item>",
    `<g:id>${xml(id)}</g:id>`,
    `<g:title>${xml(tuned?.searchName ?? product.name)}</g:title>`,
    `<g:description>${xml(productMetaDescription(product))}</g:description>`,
    `<g:link>${xml(link)}</g:link>`,
    `<g:image_link>${xml(absoluteAssetUrl(origin, image))}</g:image_link>`,
    `<g:availability>${product.stock > 0 ? "in_stock" : "out_of_stock"}</g:availability>`,
    `<g:price>${xml(price)}</g:price>`,
    brand ? `<g:brand>${xml(brand)}</g:brand>` : "",
    tuned ? `<g:product_type>${xml(tuned.category)}</g:product_type>` : "",
    tuned
      ? `<g:google_product_category>${xml(tuned.googleProductCategory)}</g:google_product_category>`
      : "",
    "<g:condition>new</g:condition>",
    gtin ? `<g:gtin>${xml(gtin)}</g:gtin>` : "",
    "</item>",
  ]
    .filter(Boolean)
    .join("");
}

export async function GET() {
  const origin = getSiteUrl();
  let products: StoreProduct[] = [];
  try {
    products = await fetchAllActiveStoreProducts();
  } catch {
    products = [];
  }

  const items = products
    .map((product) => itemXml(origin, product))
    .filter((item): item is string => Boolean(item))
    .join("");

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>
<title>${xml(SITE_NAME)}</title>
<link>${xml(origin)}</link>
<description>${xml("Active products from National Electronics, including items that are temporarily out of stock.")}</description>
${items}
</channel>
</rss>`;

  return new Response(body, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=0, s-maxage=3600",
    },
  });
}
