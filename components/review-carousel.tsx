"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { StarRatingDisplay } from "@/components/star-rating";
import {
  reviewAuthorInitials,
  reviewAuthorName,
  type StorefrontReview,
} from "@/lib/reviews";

function formatReviewDate(value: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-PK", {
    month: "short",
    year: "numeric",
  });
}

function ReviewCard({ review }: { review: StorefrontReview }) {
  const name = reviewAuthorName(review.author);
  const initials = reviewAuthorInitials(review.author);
  const date = formatReviewDate(review.createdAt);
  const quote = review.body?.trim() || "";

  return (
    <figure className="flex w-[min(18rem,82vw)] shrink-0 snap-start flex-col self-stretch overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm sm:w-[calc((100%-1.25rem)/2)] sm:rounded-2xl lg:w-[calc((100%-2.5rem)/3)]">
      <Link
        href={review.productHref}
        className="flex items-center gap-3 border-b border-slate-100 bg-slate-50 px-3.5 py-3 sm:px-5 sm:py-3.5"
      >
        <span className="relative size-14 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white sm:size-16">
          {review.productImageUrl ? (
            <Image
              src={review.productImageUrl}
              alt={review.productImageAlt || review.productName}
              fill
              sizes="64px"
              className="object-contain p-1"
            />
          ) : (
            <span className="grid size-full place-items-center text-sm font-bold text-brand-900">
              {review.productName.charAt(0)}
            </span>
          )}
        </span>
        <span className="min-w-0">
          <span className="block text-[10px] font-semibold text-slate-400 sm:text-[11px]">
            Reviewed product
          </span>
          <span className="mt-0.5 line-clamp-2 text-xs font-semibold text-brand-950 hover:underline sm:text-sm">
            {review.productName}
          </span>
        </span>
      </Link>

      <div className="flex flex-1 flex-col p-3.5 sm:p-5">
        <StarRatingDisplay rating={review.rating} />
        {review.title ? (
          <figcaption className="mt-2 line-clamp-2 text-[13px] font-bold text-brand-950 sm:text-sm">
            {review.title}
          </figcaption>
        ) : null}
        {quote ? (
          <blockquote className="mt-1.5 line-clamp-3 flex-1 text-[13px] leading-snug text-pretty text-slate-500 sm:mt-2 sm:text-sm sm:leading-relaxed sm:line-clamp-4">
            &ldquo;{quote}&rdquo;
          </blockquote>
        ) : review.title ? null : (
          <p className="mt-1.5 flex-1 text-[13px] leading-snug text-slate-500 sm:mt-2 sm:text-sm">
            Rated this product {review.rating} out of 5.
          </p>
        )}
        <div className="mt-auto flex items-center gap-2.5 border-t border-slate-100 pt-3 sm:gap-3 sm:pt-4">
          {review.author.avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={review.author.avatar}
              alt=""
              className="size-7 rounded-full object-cover sm:size-9"
            />
          ) : (
            <span className="grid size-7 place-items-center rounded-full bg-brand-900 text-[10px] font-bold text-gold-300 sm:size-9 sm:text-xs">
              {initials}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-slate-800">{name}</p>
            <p className="truncate text-[11px] text-slate-400">
              {review.isVerifiedPurchase ? "Verified purchase" : "Customer"}
              {date ? ` · ${date}` : ""}
            </p>
          </div>
        </div>
      </div>
    </figure>
  );
}

function ArrowIcon({ direction }: { direction: "left" | "right" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      className="size-5"
      aria-hidden
    >
      <path
        d={direction === "left" ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6"}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ReviewCarousel({ reviews }: { reviews: StorefrontReview[] }) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const updateButtons = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanPrev(el.scrollLeft > 4);
    setCanNext(maxScroll > 4 && el.scrollLeft < maxScroll - 4);
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;

    updateButtons();
    el.addEventListener("scroll", updateButtons, { passive: true });
    const observer = new ResizeObserver(updateButtons);
    observer.observe(el);

    return () => {
      el.removeEventListener("scroll", updateButtons);
      observer.disconnect();
    };
  }, [reviews.length, updateButtons]);

  const scrollByCard = (direction: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const card = el.querySelector("figure");
    const styles = getComputedStyle(el);
    const gap = Number.parseFloat(styles.columnGap || styles.gap || "0") || 0;
    const amount = card
      ? card.getBoundingClientRect().width + gap
      : el.clientWidth * 0.8;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    el.scrollBy({
      left: direction * amount,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  };

  const showControls = canPrev || canNext;

  return (
    <div className="relative mt-4 sm:mt-10 sm:px-12">
      {showControls ? (
        <>
          <button
            type="button"
            onClick={() => scrollByCard(-1)}
            disabled={!canPrev}
            aria-label="Previous reviews"
            className="absolute top-1/2 left-0 z-10 hidden size-11 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white text-brand-950 shadow-md transition-colors hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-40 sm:grid"
          >
            <ArrowIcon direction="left" />
          </button>
          <button
            type="button"
            onClick={() => scrollByCard(1)}
            disabled={!canNext}
            aria-label="Next reviews"
            className="absolute top-1/2 right-0 z-10 hidden size-11 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white text-brand-950 shadow-md transition-colors hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-40 sm:grid"
          >
            <ArrowIcon direction="right" />
          </button>
        </>
      ) : null}

      <div
        ref={scrollerRef}
        className="no-scrollbar -mx-4 flex snap-x snap-mandatory items-stretch gap-3 overflow-x-auto scroll-smooth px-4 pb-1 motion-reduce:scroll-auto sm:mx-0 sm:gap-5 sm:px-0"
        aria-roledescription="carousel"
        aria-label="Customer reviews"
      >
        {reviews.map((review) => (
          <ReviewCard key={review.id} review={review} />
        ))}
      </div>
    </div>
  );
}
