import type { Metadata } from "next";
import Link from "next/link";
import { fetchAllActiveBrands } from "@/app/store/storefrontServer";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";

export const metadata: Metadata = {
  title: "Brands",
  description:
    "Shop home appliances by brand at National Electronics in Arifwala, with paid delivery across Pakistan.",
  alternates: { canonical: "/brands" },
};

export default async function BrandsIndexPage() {
  let brands: Awaited<ReturnType<typeof fetchAllActiveBrands>> = [];
  try {
    brands = await fetchAllActiveBrands();
  } catch {
    brands = [];
  }

  return (
    <>
      <Header />
      <main className="flex-1">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:py-14">
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-brand-950">
            Shop by brand
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">
            Browse air conditioners, refrigerators, and other appliances from
            the brands stocked at National Electronics.
          </p>
          {brands.length === 0 ? (
            <p className="mt-10 rounded-2xl border border-slate-200 bg-white px-4 py-8 text-sm text-slate-500">
              Brands will appear here once they are published.
            </p>
          ) : (
            <ul className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {brands.map((brand) => (
                <li key={brand.id}>
                  <Link
                    href={`/brands/${brand.slug}`}
                    className="flex h-full items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 py-8 text-center font-display text-lg font-bold text-brand-950 shadow-sm hover:border-brand-700"
                  >
                    {brand.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
