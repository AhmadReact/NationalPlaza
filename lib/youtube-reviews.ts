import "server-only";
import { cache } from "react";
import {
  FALLBACK_YOUTUBE_REVIEWS,
  YOUTUBE_CHANNEL_ID,
  pickYoutubeReviews,
  type YoutubeReview,
} from "@/lib/social";

const FEED_URL = `https://www.youtube.com/feeds/videos.xml?channel_id=${YOUTUBE_CHANNEL_ID}`;

function decodeXml(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .trim();
}

function tagValue(block: string, tag: string): string {
  const match = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return match ? decodeXml(match[1]) : "";
}

export function parseYoutubeFeed(xml: string): YoutubeReview[] {
  const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/gi)];
  const videos: YoutubeReview[] = [];

  for (const entry of entries) {
    const block = entry[1];
    const id = tagValue(block, "yt:videoId");
    const title = tagValue(block, "title");
    const publishedAt = tagValue(block, "published");
    if (!/^[A-Za-z0-9_-]{11}$/.test(id) || !title) continue;
    videos.push({ id, title, publishedAt });
  }

  return videos;
}

async function loadYoutubeReviews(): Promise<YoutubeReview[]> {
  try {
    const response = await fetch(FEED_URL, {
      headers: { accept: "application/atom+xml, application/xml, text/xml" },
      next: { revalidate: 3600, tags: ["youtube-reviews"] },
    });
    if (!response.ok) return FALLBACK_YOUTUBE_REVIEWS;
    const xml = await response.text();
    const videos = pickYoutubeReviews(parseYoutubeFeed(xml));
    return videos.length > 0 ? videos : FALLBACK_YOUTUBE_REVIEWS;
  } catch {
    return FALLBACK_YOUTUBE_REVIEWS;
  }
}

export const fetchYoutubeReviews = cache(loadYoutubeReviews);
