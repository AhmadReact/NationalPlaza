"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { heroSlides } from "@/lib/data";
import { ApplianceArt } from "./appliance-art";
import {
  BannerLink,
  useLiveStoreBanners,
} from "@/components/storefront-banners";
import type { Banner } from "@/app/admin/(panel)/banners/store/bannerAPI";

const AUTOPLAY_MS = 5000;

/**
 * One frame for every slide: 1080×1350 on phones, 1920×900 from the sm breakpoint.
 * Width shrinks on a short window so the whole picture stays on screen.
 * Keep these ratios in sync with lib/hero-banner-spec.ts.
 */
const heroFrameClass =
  "relative mx-auto aspect-[1080/1350] w-[min(100%,calc((100svh-var(--site-header-height,9.625rem))*1080/1350))] overflow-hidden sm:aspect-[1920/900] sm:w-[min(100%,calc((100svh-var(--site-header-height,9.625rem))*1920/900))]";

const heroSkeletonClass = `${heroFrameClass} bg-zinc-950`;

const heroImageClass = "absolute inset-0 h-full w-full object-contain object-center";

function useSiteHeaderHeight() {
  useLayoutEffect(() => {
    const header = document.querySelector("header");
    if (!header) return;

    const apply = () => {
      const height = Math.ceil(header.getBoundingClientRect().height);
      document.documentElement.style.setProperty(
        "--site-header-height",
        `${height}px`,
      );
    };

    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(header);
    window.addEventListener("resize", apply);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", apply);
    };
  }, []);
}

export function HeroSlider({
  initialBanners = [],
}: {
  initialBanners?: Banner[];
}) {
  const { data, isLoading } = useLiveStoreBanners({ placement: "HOME_HERO" });
  const banners = (data?.data ?? initialBanners).filter(
    (banner) => banner.imageUrl,
  );
  useSiteHeaderHeight();

  if (isLoading && banners.length === 0) {
    return (
      <section aria-label="Special offers" className="relative">
        <div className={`${heroSkeletonClass} animate-pulse`} />
      </section>
    );
  }

  if (banners.length > 0) {
    return <CmsHeroSlider banners={banners} />;
  }

  return <StaticHeroSlider />;
}

function HeroBannerImage({
  banner,
  priority = false,
}: {
  banner: Banner;
  priority?: boolean;
}) {
  const alt = banner.alt ?? banner.title ?? "";
  const desktop = banner.imageUrl;
  const mobile = banner.mobileImageUrl;
  if (!desktop) return null;

  if (!mobile) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={desktop}
        alt={alt}
        className={heroImageClass}
        fetchPriority={priority ? "high" : "auto"}
      />
    );
  }

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={mobile}
        alt={alt}
        className={`${heroImageClass} sm:hidden`}
        fetchPriority={priority ? "high" : "auto"}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={desktop}
        alt=""
        className={`${heroImageClass} hidden sm:block`}
        fetchPriority={priority ? "high" : "auto"}
      />
    </>
  );
}

/**
 * Soft blurred copy of the current banner behind the sharp one. Banners that are
 * not exactly the recommended size get blended edges instead of black bars.
 */
function HeroBackdrop({ banner }: { banner: Banner }) {
  const desktop = banner.imageUrl;
  const mobile = banner.mobileImageUrl;
  if (!desktop) return null;

  const blurClass =
    "pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-80 blur-3xl saturate-150";

  return (
    <div aria-hidden className="absolute inset-0 bg-black">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={mobile ?? desktop}
        alt=""
        className={`${blurClass} sm:hidden`}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={desktop} alt="" className={`${blurClass} hidden sm:block`} />
      <div className="absolute inset-0 bg-black/20" />
    </div>
  );
}

function CmsHeroSlider({ banners }: { banners: Banner[] }) {
  const [index, setIndex] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const count = banners.length;

  const goTo = useCallback(
    (i: number) => {
      setIndex((i + count) % count);
    },
    [count],
  );

  const restartAutoplay = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    if (count < 2) return;
    timer.current = setInterval(
      () => setIndex((value) => (value + 1) % count),
      AUTOPLAY_MS,
    );
  }, [count]);

  useEffect(() => {
    restartAutoplay();
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [restartAutoplay]);

  function handleNav(i: number) {
    goTo(i);
    restartAutoplay();
  }

  return (
    <section
      aria-label="Special offers"
      className="relative overflow-hidden bg-black"
    >
      <HeroBackdrop banner={banners[index] ?? banners[0]} />
      <div className={heroFrameClass}>
        {banners.map((banner, i) =>
          i === index ? (
            <BannerLink
              key={banner.id}
              banner={banner}
              className="absolute inset-0 block animate-[hero-fade_0.5s_ease-out]"
            >
              <HeroBannerImage banner={banner} priority={i === 0} />
            </BannerLink>
          ) : null,
        )}
      </div>

      {count > 1 ? (
          <>
            <button
              type="button"
              onClick={() => handleNav(index - 1)}
              aria-label="Previous slide"
              className="absolute left-3 top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur transition-colors hover:bg-white/25 sm:grid"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                className="h-5 w-5"
              >
                <path
                  d="m15 18-6-6 6-6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => handleNav(index + 1)}
              aria-label="Next slide"
              className="absolute right-3 top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur transition-colors hover:bg-white/25 sm:grid"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                className="h-5 w-5"
              >
                <path
                  d="m9 6 6 6-6 6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <div className="absolute bottom-5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2">
              {banners.map((banner, i) => (
                <button
                  key={banner.id}
                  type="button"
                  onClick={() => handleNav(i)}
                  aria-label={`Go to slide ${i + 1}`}
                  className={`h-2 rounded-full transition-all duration-300 ${
                    i === index
                      ? "w-8 bg-gold-400"
                      : "w-2 bg-white/40 hover:bg-white/70"
                  }`}
                />
              ))}
            </div>
          </>
        ) : null}
    </section>
  );
}

function StaticHeroSlider() {
  const [index, setIndex] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const goTo = useCallback((i: number) => {
    setIndex((i + heroSlides.length) % heroSlides.length);
  }, []);

  const restartAutoplay = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = setInterval(
      () => setIndex((v) => (v + 1) % heroSlides.length),
      AUTOPLAY_MS,
    );
  }, []);

  useEffect(() => {
    restartAutoplay();
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [restartAutoplay]);

  function handleNav(i: number) {
    goTo(i);
    restartAutoplay();
  }

  return (
    <section aria-label="Special offers" className="relative">
      <div className="relative h-[480px] overflow-hidden sm:h-[440px]">
        {heroSlides.map((slide, i) => (
          <article
            key={slide.id}
            className={`absolute inset-0 bg-gradient-to-br ${slide.gradient} transition-all duration-700 ease-out ${
              i === index
                ? "translate-x-0 opacity-100"
                : i < index
                  ? "pointer-events-none -translate-x-8 opacity-0"
                  : "pointer-events-none translate-x-8 opacity-0"
            }`}
            aria-hidden={i !== index}
          >
            <div
              className="absolute inset-0 opacity-[0.07]"
              style={{
                backgroundImage:
                  "linear-gradient(rgba(255,255,255,.6) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.6) 1px, transparent 1px)",
                backgroundSize: "48px 48px",
              }}
            />
            <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
            <div className="absolute -bottom-32 left-1/4 h-72 w-72 rounded-full bg-gold-400/20 blur-3xl" />

            <div className="relative mx-auto flex h-full max-w-7xl flex-col-reverse items-center justify-center gap-6 px-6 sm:flex-row sm:justify-between sm:gap-10 lg:px-12">
              <div className="max-w-xl pb-10 text-center sm:pb-0 sm:text-left">
                <p className="inline-flex items-center gap-2 rounded-full border border-gold-400/40 bg-gold-400/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-gold-300 sm:text-sm">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-gold-400" />
                  {slide.kicker}
                </p>
                <p className="mt-4 font-display text-3xl font-extrabold leading-tight text-white sm:text-5xl">
                  {slide.title}{" "}
                  <span className="bg-gradient-to-r from-gold-300 to-gold-500 bg-clip-text text-transparent">
                    {slide.highlight}
                  </span>
                </p>
                <p className="mt-4 text-sm leading-relaxed text-white/70 sm:text-base">
                  {slide.subtitle}
                </p>
                <div className="mt-7 flex flex-wrap items-center justify-center gap-4 sm:justify-start">
                  <a
                    href={slide.href}
                    className="rounded-full bg-gold-400 px-7 py-3 text-sm font-bold text-brand-950 shadow-lg shadow-gold-500/30 transition-all hover:-translate-y-0.5 hover:bg-gold-300 hover:shadow-gold-400/40"
                  >
                    {slide.cta}
                  </a>
                  <div className="flex items-center gap-3 text-white">
                    <span className="font-display text-2xl font-extrabold text-gold-300">
                      {slide.stat.value}
                    </span>
                    <span className="text-left text-xs uppercase tracking-wider leading-tight text-white/60">
                      {slide.stat.label}
                    </span>
                  </div>
                </div>
              </div>

              <div className="relative shrink-0 pt-8 sm:pt-0">
                <div className="absolute inset-0 scale-125 rounded-full bg-white/5 blur-2xl" />
                <ApplianceArt
                  kind={slide.art}
                  className="animate-float relative h-36 w-36 text-white/90 drop-shadow-2xl sm:h-64 sm:w-64"
                />
              </div>
            </div>
          </article>
        ))}

        <button
          type="button"
          onClick={() => handleNav(index - 1)}
          aria-label="Previous slide"
          className="absolute left-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur transition-colors hover:bg-white/25 sm:grid"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            className="h-5 w-5"
          >
            <path
              d="m15 18-6-6 6-6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <button
          type="button"
          onClick={() => handleNav(index + 1)}
          aria-label="Next slide"
          className="absolute right-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur transition-colors hover:bg-white/25 sm:grid"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            className="h-5 w-5"
          >
            <path d="m9 6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        <div className="absolute bottom-5 left-1/2 flex -translate-x-1/2 items-center gap-2">
          {heroSlides.map((slide, i) => (
            <button
              key={slide.id}
              type="button"
              onClick={() => handleNav(i)}
              aria-label={`Go to slide ${i + 1}`}
              className={`h-2 rounded-full transition-all duration-300 ${
                i === index ? "w-8 bg-gold-400" : "w-2 bg-white/40 hover:bg-white/70"
              }`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
