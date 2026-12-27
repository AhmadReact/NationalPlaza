import Link from "next/link";
import { BrandsMarquee } from "@/components/brands-marquee";
import { Categories } from "@/components/categories";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { Heritage } from "@/components/heritage";
import { HeroSlider } from "@/components/hero-slider";
import { HomePromoBanners } from "@/components/storefront-banners";
import { HomeProducts } from "@/components/home-products";
import { Testimonials } from "@/components/testimonials";
import { TrustStrip } from "@/components/trust-strip";
import { YoutubeReviews } from "@/components/youtube-reviews";
import { JsonLd } from "@/components/json-ld";
import {
  fetchHomePage,
  fetchStoreBanners,
  fetchStorefrontReviews,
} from "@/app/store/storefrontServer";
import { fetchYoutubeReviews } from "@/lib/youtube-reviews";
import { getSiteUrl } from "@/lib/seo";
import { youtubeWatchUrl } from "@/lib/social";
import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default async function Home() {
  const [heroBanners, promoBanners, home, youtubeReviews, reviewFeed] =
    await Promise.all([
      fetchStoreBanners("HOME_HERO").catch(() => []),
      fetchStoreBanners("HOME_PROMO").catch(() => []),
      fetchHomePage().catch(() => null),
      fetchYoutubeReviews(),
      fetchStorefrontReviews(),
    ]);
  const origin = getSiteUrl();

  return (
    <>
      {youtubeReviews.length > 0 ? (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: "National Electronics product reviews",
            itemListElement: youtubeReviews.map((video, index) => ({
              "@type": "ListItem",
              position: index + 1,
              item: {
                "@type": "VideoObject",
                name: video.title,
                url: youtubeWatchUrl(video.id),
                embedUrl: `https://www.youtube-nocookie.com/embed/${video.id}`,
                thumbnailUrl: `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`,
                uploadDate: video.publishedAt || undefined,
                publisher: { "@id": `${origin}/#organization` },
              },
            })),
          }}
        />
      ) : null}
      <Header />
      <main className="flex-1">
        <HeroSlider initialBanners={heroBanners} />
        <Categories initialCategories={home?.categories ?? []} />
        <HomePromoBanners initialBanners={promoBanners} />
        <HomeProducts initialPage={home} />
        <BrandsMarquee />
        <Heritage />
        <Testimonials feed={reviewFeed} />
        <YoutubeReviews videos={youtubeReviews} />
        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-7xl px-4 py-6 sm:py-8">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-brand-950 sm:text-3xl">
              Home appliances in Pakistan
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base">
              National Electronics in Arifwala has sold genuine air
              conditioners, refrigerators, air coolers, and LED TVs since 1946.
              Delivery covers Pakistan and typically takes 3–5 days. The shipping
              charge is confirmed at checkout, and you can pay by cash on
              delivery, card, or bank transfer.
            </p>
            {home?.categories?.length ? (
              <ul className="mt-4 flex flex-wrap gap-2">
                {home.categories.map((category) => (
                  <li key={category.id}>
                    <Link
                      href={category.href || `/categories/${category.slug}`}
                      className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-brand-900 transition-colors hover:border-brand-300 hover:bg-brand-50"
                    >
                      Shop {category.name}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </section>
        <TrustStrip />
      </main>
      <Footer />
    </>
  );
}
