import { ProductVideoProvider } from '../../generated/prisma/client';

export type ParsedProductVideo = {
  provider: ProductVideoProvider;
  url: string;
};

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const INSTAGRAM_CODE = /^[A-Za-z0-9_-]{5,}$/;
const FACEBOOK_ID = /^\d+$/;
const FACEBOOK_CODE = /^[A-Za-z0-9_-]+$/;

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'm.youtube.com',
  'youtube-nocookie.com',
  'youtu.be',
]);

const FACEBOOK_HOSTS = new Set([
  'facebook.com',
  'm.facebook.com',
  'web.facebook.com',
  'mbasic.facebook.com',
  'fb.watch',
]);

const INSTAGRAM_HOSTS = new Set(['instagram.com']);

export function parseProductVideoUrl(raw: string): ParsedProductVideo | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  if (parsed.username || parsed.password) {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

  if (YOUTUBE_HOSTS.has(host)) {
    const id = extractYouTubeId(parsed, host);
    if (!id) {
      return null;
    }
    return {
      provider: ProductVideoProvider.YOUTUBE,
      url: `https://www.youtube.com/watch?v=${id}`,
    };
  }

  if (FACEBOOK_HOSTS.has(host)) {
    const url = canonicalFacebookUrl(parsed, host);
    if (!url) {
      return null;
    }
    return { provider: ProductVideoProvider.FACEBOOK, url };
  }

  if (INSTAGRAM_HOSTS.has(host)) {
    const url = canonicalInstagramUrl(parsed);
    if (!url) {
      return null;
    }
    return { provider: ProductVideoProvider.INSTAGRAM, url };
  }

  return null;
}

export function toProductVideo(
  provider: ProductVideoProvider | null | undefined,
  url: string | null | undefined,
): { provider: ProductVideoProvider; url: string; embedUrl: string } | null {
  if (!provider || !url) {
    return null;
  }

  const embedUrl = buildEmbedUrl(provider, url);
  if (!embedUrl) {
    return null;
  }

  return { provider, url, embedUrl };
}

function extractYouTubeId(url: URL, host: string): string | null {
  if (host === 'youtu.be') {
    const id = firstPathSegment(url);
    return YOUTUBE_ID.test(id ?? '') ? id : null;
  }

  const parts = pathParts(url);
  if (parts[0] === 'watch') {
    const id = url.searchParams.get('v');
    return id && YOUTUBE_ID.test(id) ? id : null;
  }

  if (
    parts[0] === 'embed' ||
    parts[0] === 'shorts' ||
    parts[0] === 'live' ||
    parts[0] === 'v'
  ) {
    const id = parts[1];
    return id && YOUTUBE_ID.test(id) ? id : null;
  }

  return null;
}

function canonicalFacebookUrl(url: URL, host: string): string | null {
  if (host === 'fb.watch') {
    const code = firstPathSegment(url);
    if (!code || !FACEBOOK_CODE.test(code)) {
      return null;
    }
    return `https://www.fb.watch/${code}`;
  }

  const parts = pathParts(url);
  const videoId = url.searchParams.get('v');

  if (
    (parts[0] === 'watch' || parts[0] === 'video.php') &&
    videoId &&
    FACEBOOK_ID.test(videoId)
  ) {
    return `https://www.facebook.com/watch/?v=${videoId}`;
  }

  if (
    (parts[0] === 'reel' || parts[0] === 'reels') &&
    parts[1] &&
    FACEBOOK_CODE.test(parts[1])
  ) {
    return `https://www.facebook.com/reel/${parts[1]}`;
  }

  if (
    parts[0] === 'share' &&
    (parts[1] === 'v' || parts[1] === 'r') &&
    parts[2] &&
    FACEBOOK_CODE.test(parts[2])
  ) {
    return `https://www.facebook.com/share/${parts[1]}/${parts[2]}`;
  }

  const videosIndex = parts.indexOf('videos');
  if (videosIndex > 0) {
    const id = [...parts.slice(videosIndex + 1)]
      .reverse()
      .find((part) => FACEBOOK_ID.test(part));
    if (id) {
      return `https://www.facebook.com/${parts[0]}/videos/${id}`;
    }
  }

  return null;
}

function canonicalInstagramUrl(url: URL): string | null {
  const parts = pathParts(url);
  let kind = parts[0];
  let code = parts[1];

  if (
    kind !== 'reel' &&
    kind !== 'reels' &&
    kind !== 'p' &&
    kind !== 'tv' &&
    parts.length >= 3
  ) {
    kind = parts[1];
    code = parts[2];
  }

  if (kind === 'reels') {
    kind = 'reel';
  }

  if (
    (kind !== 'reel' && kind !== 'p' && kind !== 'tv') ||
    !code ||
    !INSTAGRAM_CODE.test(code)
  ) {
    return null;
  }

  return `https://www.instagram.com/${kind}/${code}`;
}

function buildEmbedUrl(
  provider: ProductVideoProvider,
  url: string,
): string | null {
  if (provider === ProductVideoProvider.YOUTUBE) {
    const id = new URL(url).searchParams.get('v');
    if (!id || !YOUTUBE_ID.test(id)) {
      return null;
    }
    return `https://www.youtube-nocookie.com/embed/${id}`;
  }

  if (provider === ProductVideoProvider.FACEBOOK) {
    return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false`;
  }

  if (provider === ProductVideoProvider.INSTAGRAM) {
    const path = new URL(url).pathname.replace(/\/$/, '');
    if (!/^\/(reel|p|tv)\/[A-Za-z0-9_-]+$/.test(path)) {
      return null;
    }
    return `https://www.instagram.com${path}/embed`;
  }

  return null;
}

function pathParts(url: URL): string[] {
  return url.pathname.split('/').filter(Boolean);
}

function firstPathSegment(url: URL): string | null {
  return pathParts(url)[0] ?? null;
}
