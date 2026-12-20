import Link from "next/link";
import { ReviewCarousel } from "@/components/review-carousel";
import { StarRatingDisplay } from "@/components/star-rating";
import type { StorefrontReviewFeed } from "@/lib/reviews";

function reviewCountLabel(total: number): string {
  return `${total} review${total === 1 ? "" : "s"}`;
}

export function Testimonials({
  feed,
}: {
  feed: StorefrontReviewFeed;
}) {
  const reviews = feed.reviews;
  const hasReviews = reviews.length > 0 && feed.totalReviews > 0;

  return (
    <section id="reviews" className="scroll-mt-32 py-5 sm:py-16">
      <div className="mx-auto max-w-7xl px-4">
        <div className="flex items-end justify-between gap-3 sm:flex-col sm:items-center sm:text-center">
          <div>
            <span className="hidden h-1.5 w-16 rounded-full bg-gradient-to-r from-gold-500 to-gold-300 sm:mx-auto sm:block" />
            <h2 className="font-display text-lg font-extrabold tracking-tight text-balance text-brand-950 sm:mt-3 sm:text-3xl">
              Let Customers Speak For Us
            </h2>
            {hasReviews ? (
              <div className="mt-1 flex items-center gap-1.5 sm:mt-3 sm:justify-center sm:gap-2">
                <StarRatingDisplay rating={feed.averageRating} size="md" />
                <span className="text-[11px] text-slate-500 sm:text-sm">
                  {feed.averageRating.toFixed(1)} · {reviewCountLabel(feed.totalReviews)}
                </span>
              </div>
            ) : (
              <p className="mt-1 max-w-xl text-sm leading-relaxed text-slate-500 sm:mt-3">
                Reviews from delivered orders appear here.
              </p>
            )}
          </div>
        </div>

        {hasReviews ? (
          <ReviewCarousel reviews={reviews} />
        ) : (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-white px-4 py-6 text-sm leading-relaxed text-slate-500 sm:mt-10 sm:px-6">
            No customer reviews have been published yet. After an order is
            delivered, you can rate the product from{" "}
            <Link
              href="/track-order"
              className="font-semibold text-brand-700 underline decoration-brand-700/40 underline-offset-2 hover:text-brand-900"
            >
              Track Order
            </Link>
            .
          </div>
        )}
      </div>
    </section>
  );
}
