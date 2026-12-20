"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import {
  YOUTUBE_CHANNEL_URL,
  youtubeEmbedUrl,
  youtubeThumbnailUrl,
  youtubeWatchUrl,
  type YoutubeReview,
} from "@/lib/social";
import { SocialLinks } from "@/components/social-links";

function shortTitle(title: string): string {
  return title.replace(/\s*\|\s*National Electronics.*$/i, "").trim();
}

export function YoutubeReviews({ videos }: { videos: YoutubeReview[] }) {
  const [activeId, setActiveId] = useState(videos[0]?.id ?? "");
  const [playing, setPlaying] = useState(false);
  const active = useMemo(
    () => videos.find((video) => video.id === activeId) ?? videos[0],
    [activeId, videos],
  );

  if (!active) return null;

  return (
    <section id="youtube-reviews" className="scroll-mt-32 bg-white py-8 sm:py-16">
      <div className="mx-auto max-w-7xl px-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="hidden h-1.5 w-16 rounded-full bg-gradient-to-r from-gold-500 to-gold-300 sm:block" />
            <h2 className="font-display text-lg font-extrabold tracking-tight text-brand-950 sm:mt-3 sm:text-3xl">
              Watch our product reviews
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-500 sm:mt-3 sm:text-base">
              Unboxings and reviews from the National Electronics showroom in
              Arifwala. Play a video here, or follow the store on YouTube,
              TikTok, Facebook, and Instagram.
            </p>
          </div>
          <a
            href={YOUTUBE_CHANNEL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-fit items-center whitespace-nowrap rounded-full bg-brand-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
          >
            Open YouTube channel
          </a>
        </div>

        <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,0.8fr)] lg:items-start">
          <div>
            <div className="relative overflow-hidden rounded-2xl bg-brand-950 shadow-lg shadow-brand-950/10">
              <div className="relative aspect-video">
                {playing ? (
                  <iframe
                    src={`${youtubeEmbedUrl(active.id)}&autoplay=1`}
                    title={active.title}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                    className="absolute inset-0 h-full w-full border-0"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setPlaying(true)}
                    className="group absolute inset-0"
                    aria-label={`Play ${shortTitle(active.title)}`}
                  >
                    <Image
                      src={youtubeThumbnailUrl(active.id)}
                      alt=""
                      fill
                      sizes="(min-width: 1024px) 720px, 100vw"
                      className="object-cover"
                      unoptimized
                    />
                    <span className="absolute inset-0 bg-brand-950/25 transition-colors group-hover:bg-brand-950/35" />
                    <span className="absolute inset-0 grid place-items-center">
                      <span className="grid size-14 place-items-center rounded-full bg-gold-400 text-brand-950 shadow-lg shadow-brand-950/30 transition-transform group-hover:scale-105 sm:size-16">
                        <svg viewBox="0 0 24 24" fill="currentColor" className="ml-0.5 h-7 w-7" aria-hidden="true">
                          <path d="M8 5.5v13l11-6.5-11-6.5z" />
                        </svg>
                      </span>
                    </span>
                  </button>
                )}
              </div>
            </div>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-sm font-bold text-brand-950 sm:text-base">
                {shortTitle(active.title)}
              </h3>
              <a
                href={youtubeWatchUrl(active.id)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-semibold text-brand-700 hover:underline"
              >
                Watch on YouTube
              </a>
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <ul className="grid gap-2">
              {videos.map((video) => {
                const selected = video.id === active.id;
                return (
                  <li key={video.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveId(video.id);
                        setPlaying(true);
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl border p-2 text-left transition-colors ${
                        selected
                          ? "border-brand-300 bg-brand-50"
                          : "border-slate-200 bg-slate-50 hover:border-brand-200 hover:bg-white"
                      }`}
                    >
                      <span className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-brand-950">
                        <Image
                          src={youtubeThumbnailUrl(video.id)}
                          alt=""
                          fill
                          sizes="96px"
                          className="object-cover"
                          unoptimized
                        />
                      </span>
                      <span className="min-w-0">
                        <span className="line-clamp-2 text-sm font-semibold text-brand-950">
                          {shortTitle(video.title)}
                        </span>
                        <span className="mt-0.5 block text-xs text-slate-500">
                          {selected && playing ? "Now playing" : "Play review"}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-bold uppercase tracking-widest text-slate-400">
                Follow the store
              </p>
              <div className="mt-3">
                <SocialLinks tone="light" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
