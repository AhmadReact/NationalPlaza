import { createApi } from "@reduxjs/toolkit/query/react";
import { baseQueryWithInterceptor } from "@/lib/store/baseQuery";

type Envelope<T> = {
  success: boolean;
  message: string;
  data: T;
};

export type SeoAuditItem = {
  id: string;
  name: string;
  slug: string;
  productId?: string;
};

export type SeoAudit = {
  searchConsoleConfigured: boolean;
  missingDescription: { count: number; items: SeoAuditItem[] };
  missingAlt: { count: number; items: SeoAuditItem[] };
  missingImage: { count: number; items: SeoAuditItem[] };
  missingCategoryDescription: { count: number; items: SeoAuditItem[] };
};

export type SearchMetric = {
  key: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
};

export type SearchAnalytics =
  | { connected: false; reason: string }
  | {
      connected: true;
      startDate: string;
      endDate: string;
      totals: Omit<SearchMetric, "key">;
      queries: SearchMetric[];
      pages: SearchMetric[];
    };

export type UrlInspection = {
  url: string;
  verdict: string | null;
  coverageState: string | null;
  indexingState: string | null;
  lastCrawlTime: string | null;
  pageFetchState: string | null;
  robotsTxtState: string | null;
};

export const seoApi = createApi({
  reducerPath: "seoApi",
  baseQuery: baseQueryWithInterceptor,
  endpoints: (builder) => ({
    getSeoAudit: builder.query<SeoAudit, void>({
      query: () => "/admin/seo/audit",
      transformResponse: (response: Envelope<SeoAudit>) => response.data,
    }),
    getSearchAnalytics: builder.query<SearchAnalytics, void>({
      query: () => "/admin/seo/search-analytics",
      transformResponse: (response: Envelope<SearchAnalytics>) => response.data,
    }),
    inspectUrl: builder.mutation<UrlInspection, { url: string }>({
      query: (body) => ({
        url: "/admin/seo/inspect",
        method: "POST",
        body,
      }),
      transformResponse: (response: Envelope<UrlInspection>) => response.data,
    }),
    getAiDraftStatus: builder.query<{ configured: boolean }, void>({
      query: () => "/admin/seo/ai-status",
      transformResponse: (response: Envelope<{ configured: boolean }>) =>
        response.data,
    }),
    draftProductDescription: builder.mutation<{ description: string }, string>({
      query: (id) => ({
        url: `/admin/seo/products/${id}/description-draft`,
        method: "POST",
      }),
      transformResponse: (response: Envelope<{ description: string }>) =>
        response.data,
    }),
  }),
});

export const {
  useGetSeoAuditQuery,
  useGetSearchAnalyticsQuery,
  useInspectUrlMutation,
  useGetAiDraftStatusQuery,
  useDraftProductDescriptionMutation,
} = seoApi;
