export const META_PIXEL_ID = "1704797734634796";
export const META_PIXEL_CURRENCY = "PKR";

type MetaPixelParams = Record<string, unknown>;

type MetaPixelOptions = {
  eventID?: string;
};

declare global {
  interface Window {
    fbq?: (
      command: string,
      eventName: string,
      params?: MetaPixelParams,
      options?: MetaPixelOptions,
    ) => void;
  }
}

function isAdminPath(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

function fireMetaEvent(
  eventName: string,
  params?: MetaPixelParams,
  options?: MetaPixelOptions,
): boolean {
  if (typeof window.fbq !== "function") return false;

  if (options?.eventID) {
    window.fbq("track", eventName, params ?? {}, options);
  } else if (params) {
    window.fbq("track", eventName, params);
  } else {
    window.fbq("track", eventName);
  }

  return true;
}

export function trackMetaEvent(
  eventName: string,
  params?: MetaPixelParams,
  options?: MetaPixelOptions,
): void {
  if (typeof window === "undefined") return;
  if (isAdminPath(window.location.pathname)) return;
  if (fireMetaEvent(eventName, params, options)) return;

  let attempts = 0;
  const timer = window.setInterval(() => {
    attempts += 1;
    if (fireMetaEvent(eventName, params, options) || attempts >= 40) {
      window.clearInterval(timer);
    }
  }, 250);
}

export function trackMetaPageView(): void {
  trackMetaEvent("PageView");
}
