export type SocialNetwork = "youtube" | "tiktok" | "facebook" | "instagram";

export type SocialLink = {
  id: SocialNetwork;
  label: string;
  href: string;
};

export type YoutubeReview = {
  id: string;
  title: string;
  publishedAt: string;
};

export const YOUTUBE_CHANNEL_ID = "UCUwm-PpVeS2gVQabZHL9BqQ";
export const YOUTUBE_CHANNEL_URL =
  "https://www.youtube.com/@Natioanl-Electronics-Arifwala";

export const SOCIAL_LINKS: SocialLink[] = [
  {
    id: "youtube",
    label: "YouTube",
    href: YOUTUBE_CHANNEL_URL,
  },
  {
    id: "tiktok",
    label: "TikTok",
    href: "https://www.tiktok.com/@nationalelectronics321",
  },
  {
    id: "facebook",
    label: "Facebook",
    href: "https://www.facebook.com/NationalPlaza",
  },
  {
    id: "instagram",
    label: "Instagram",
    href: "https://www.instagram.com/national.electronics123/",
  },
];

export const SOCIAL_PROFILE_URLS = SOCIAL_LINKS.map((link) => link.href);

export const FALLBACK_YOUTUBE_REVIEWS: YoutubeReview[] = [
  {
    id: "7LCvVNbIeu4",
    title:
      "Omega Instant Electric Water Tap | Unboxing, Features & Review | National Electronics",
    publishedAt: "2026-12-19T06:39:55+00:00",
  },
  {
    id: "AUoQLT-m6Ag",
    title:
      "Panasonic AWT 22 Made in Japan Iron | Unboxing, Features & Review | National Electronics",
    publishedAt: "2026-12-18T16:28:22+00:00",
  },
  {
    id: "I_hKsrNxlu8",
    title:
      "Panasonic Malaysia AWT 22 Iron | Unboxing, Features & Complete Review | National Electronics",
    publishedAt: "2026-12-18T10:15:09+00:00",
  },
  {
    id: "IU5eErEPxMk",
    title:
      "ANEX Smart Dry Iron AG-2075 Review | Design, Build Quality & Features | National Electronics",
    publishedAt: "2026-12-18T08:57:03+00:00",
  },
  {
    id: "0LxFFzFhBos",
    title:
      "Anex AG-2166 Hot Plate | Unboxing, Features & Review | National Electronics",
    publishedAt: "2026-12-15T06:35:54+00:00",
  },
  {
    id: "eAHrZRhBNhY",
    title:
      "16A Smart WiFi Plug | Unboxing, Features & Review | National Electronics",
    publishedAt: "2026-12-12T05:34:22+00:00",
  },
];

const SKIP_TITLE =
  /blooper|behind the scenes|funny|#shorts|\bshorts\b/i;
const REVIEW_TITLE =
  /review|unboxing|features|showroom tour|hot plate|iron|voltage|wifi plug|water tap|air fryer|washer/i;

export function youtubeWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

export function youtubeEmbedUrl(videoId: string): string {
  return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`;
}

export function youtubeThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export function isStoreReviewVideo(title: string): boolean {
  const value = title.trim();
  if (!value) return false;
  if (SKIP_TITLE.test(value)) return false;
  if (/^national electronics arifwala$/i.test(value)) return false;
  if (/^\d{1,2}\s+[a-z]+\s+\d{4}$/i.test(value)) return false;
  return REVIEW_TITLE.test(value);
}

export function pickYoutubeReviews(
  videos: YoutubeReview[],
  limit = 6,
): YoutubeReview[] {
  const reviews = videos.filter((video) => isStoreReviewVideo(video.title));
  const source = reviews.length > 0 ? reviews : videos;
  return source.slice(0, limit);
}
