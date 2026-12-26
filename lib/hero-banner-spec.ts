/** Homepage hero frame. Upload these sizes so the picture fills the slider with nothing cut off. */
export const HERO_DESKTOP_BANNER = { width: 1920, height: 640 } as const;
export const HERO_MOBILE_BANNER = { width: 1080, height: 1350 } as const;

export function formatBannerSize(size: { width: number; height: number }) {
  return `${size.width} × ${size.height}`;
}

export function bannerMatchesFrame(
  actual: { width: number; height: number },
  target: { width: number; height: number },
) {
  if (actual.width < 1 || actual.height < 1) return false;
  const actualRatio = actual.width / actual.height;
  const targetRatio = target.width / target.height;
  return Math.abs(actualRatio - targetRatio) / targetRatio <= 0.03;
}
