import { CLIENT_API_BASE } from "@/lib/api/clientBase";
import {
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from "@reduxjs/toolkit/query";
import { clearAdminSessionCookie } from "@/app/admin/actions";
import { logout } from "@/app/admin/login/store/authSlice";
import { getFetchErrorMessage } from "@/lib/api/errorMessage";
import { toast } from "@/lib/store/snackbarSlice";

export type BaseQueryExtraOptions = {
  /** When true, interceptor will not show an error toast */
  skipErrorToast?: boolean;
  /** When true, 401 will not logout / redirect (e.g. storefront cart probes) */
  skipAuthLogout?: boolean;
};

type TokenState = {
  auth?: { accessToken?: string | null };
  customerAuth?: { accessToken?: string | null };
};

function resolveUrl(args: string | FetchArgs): string {
  if (typeof args === "string") return args;
  return args.url ?? "";
}

function isStorefrontReviewRoute(url: string): boolean {
  return /(?:^|\/)products\/[^/]+\/reviews(?:\/summary)?(?:\?|$)/.test(
    url.split("?")[0] ?? url,
  );
}

function withAuthHeader(
  args: string | FetchArgs,
  token: string | null | undefined,
): string | FetchArgs {
  if (!token) return args;

  if (typeof args === "string") {
    return {
      url: args,
      headers: { authorization: `Bearer ${token}` },
    };
  }

  const headers = new Headers(args.headers as HeadersInit | undefined);
  if (!headers.has("authorization")) {
    headers.set("authorization", `Bearer ${token}`);
  }

  return { ...args, headers };
}

const rawBaseQuery = fetchBaseQuery({
  baseUrl: CLIENT_API_BASE,
  prepareHeaders: (headers) => {
    headers.set("accept", "application/json");
    return headers;
  },
});

function requestMethod(args: string | FetchArgs): string {
  if (typeof args === "string") return "GET";
  return (args.method ?? "GET").toUpperCase();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/** Lazy import avoids a TDZ cycle: slice → thunk → cartAPI → this file. */
async function dispatchCustomerLogout(dispatch: (action: unknown) => unknown) {
  const { customerLogout } = await import("@/app/store/customerAuthSlice");
  dispatch(customerLogout());
}

export const baseQueryWithInterceptor: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError,
  BaseQueryExtraOptions
> = async (args, api, extraOptions) => {
  const state = api.getState() as TokenState;
  const url = resolveUrl(args);
  const isCustomerRoute =
    url.includes("/customer/") || url.startsWith("customer/");
  const isGuestOrderRoute =
    url.includes("/guest/orders") || url.startsWith("guest/orders");
  const usesCustomerToken = isCustomerRoute || isStorefrontReviewRoute(url);

  const token = isGuestOrderRoute
    ? null
    : usesCustomerToken
      ? state.customerAuth?.accessToken
      : state.auth?.accessToken;

  const authedArgs = withAuthHeader(args, token);
  let result = await rawBaseQuery(authedArgs, api, extraOptions);

  // Dashboard and catalog GETs can 500 while the API waits on a full DB pool.
  if (result.error?.status === 500 && requestMethod(args) === "GET") {
    for (const delayMs of [400, 900, 1600]) {
      await sleep(delayMs);
      result = await rawBaseQuery(authedArgs, api, extraOptions);
      if (result.error?.status !== 500) break;
    }
  }

  if (result.error) {
    const status = result.error.status;
    const message = getFetchErrorMessage(result.error);

    if (!extraOptions?.skipErrorToast && status !== 403) {
      api.dispatch(toast.error(message));
    }

    if (status === 401 && !extraOptions?.skipAuthLogout) {
      if (typeof window !== "undefined") {
        const path = window.location.pathname;
        const onAdmin = path.startsWith("/admin");
        const onAdminLogin = path === "/admin/login";

        if (onAdmin) {
          api.dispatch(logout());
          try {
            await clearAdminSessionCookie();
          } catch {
            // ignore cookie clear failures
          }
          if (!onAdminLogin) {
            window.location.assign("/admin/login");
          }
        } else if (usesCustomerToken) {
          await dispatchCustomerLogout(api.dispatch);
          if (path !== "/") {
            window.location.assign("/");
          }
        }
      } else if (usesCustomerToken) {
        await dispatchCustomerLogout(api.dispatch);
      } else {
        api.dispatch(logout());
      }
    }
  }

  return result;
};
