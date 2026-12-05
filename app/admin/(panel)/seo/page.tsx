"use client";

import { useState } from "react";
import Link from "next/link";
import { AdminPageHeader, AdminPanel } from "@/components/admin/ui";
import { getFetchErrorMessage } from "@/lib/api/errorMessage";
import {
  useGetSearchAnalyticsQuery,
  useGetSeoAuditQuery,
  useInspectUrlMutation,
  type SeoAuditItem,
} from "@/app/admin/(panel)/seo/store/seoAPI";

function AuditList({
  title,
  count,
  items,
  hrefFor,
  empty,
}: {
  title: string;
  count: number;
  items: SeoAuditItem[];
  hrefFor: (item: SeoAuditItem) => string;
  empty: string;
}) {
  return (
    <AdminPanel title={`${title} (${count})`}>
      {items.length === 0 ? (
        <p className="px-5 py-4 text-sm text-slate-500">{empty}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                href={hrefFor(item)}
                className="block px-5 py-3 text-sm font-medium text-brand-900 hover:bg-brand-50"
              >
                {item.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </AdminPanel>
  );
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("en-PK", { maximumFractionDigits: 1 }).format(
    value,
  );
}

export default function AdminSeoPage() {
  const audit = useGetSeoAuditQuery();
  const analytics = useGetSearchAnalyticsQuery(undefined, {
    skip: !audit.data?.searchConsoleConfigured,
  });
  const [inspectUrl, inspectState] = useInspectUrlMutation();
  const [url, setUrl] = useState("https://nationaleshop.com/");

  const data = audit.data;

  return (
    <div>
      <AdminPageHeader
        title="SEO"
        description="Missing catalog fields, Search Console traffic for the last 28 days, and a single URL check. This page does not count indexed products."
      />

      {audit.isError ? (
        <p className="mb-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {getFetchErrorMessage(
            audit.error as {
              status?: number | string;
              data?: unknown;
              error?: string;
            },
            "Could not load the SEO audit.",
          )}
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <AuditList
          title="Products without a description"
          count={data?.missingDescription.count ?? 0}
          items={data?.missingDescription.items ?? []}
          hrefFor={(item) =>
            `/admin/products?search=${encodeURIComponent(item.name)}`
          }
          empty="Every active product has a description."
        />
        <AuditList
          title="Images without alt text"
          count={data?.missingAlt.count ?? 0}
          items={data?.missingAlt.items ?? []}
          hrefFor={(item) =>
            `/admin/products?search=${encodeURIComponent(item.name)}`
          }
          empty="Every active product image has alt text."
        />
        <AuditList
          title="Active products without an image"
          count={data?.missingImage.count ?? 0}
          items={data?.missingImage.items ?? []}
          hrefFor={(item) =>
            `/admin/products?search=${encodeURIComponent(item.name)}`
          }
          empty="Every active product has an image."
        />
        <AuditList
          title="Categories without a description"
          count={data?.missingCategoryDescription.count ?? 0}
          items={data?.missingCategoryDescription.items ?? []}
          hrefFor={(item) =>
            `/admin/categories?search=${encodeURIComponent(item.name)}`
          }
          empty="Every active category has a description."
        />
      </div>

      <div className="mt-6">
        <AdminPanel title="Search Console">
          <div className="space-y-4 px-5 py-4">
            {!data?.searchConsoleConfigured ? (
              <p className="text-sm text-slate-600">
                Search Console is not connected. Add the service account JSON
                and property URL on the API, then grant that service-account
                email access to the property.
              </p>
            ) : analytics.isError ? (
              <p className="text-sm text-red-700">
                {getFetchErrorMessage(
                  analytics.error as {
                    status?: number | string;
                    data?: unknown;
                    error?: string;
                  },
                  "Search Console did not return analytics.",
                )}
              </p>
            ) : analytics.data && !analytics.data.connected ? (
              <p className="text-sm text-slate-600">{analytics.data.reason}</p>
            ) : analytics.data?.connected ? (
              <>
                <p className="text-sm text-slate-500">
                  {analytics.data.startDate} to {analytics.data.endDate}
                </p>
                <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {(
                    [
                      ["Clicks", analytics.data.totals.clicks],
                      ["Impressions", analytics.data.totals.impressions],
                      ["CTR %", analytics.data.totals.ctr * 100],
                      ["Average position", analytics.data.totals.position],
                    ] as const
                  ).map(([label, value]) => (
                    <div
                      key={label}
                      className="rounded-xl border border-slate-200 px-3 py-3"
                    >
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {label}
                      </dt>
                      <dd className="mt-1 font-display text-xl font-bold text-brand-950">
                        {formatNumber(value)}
                      </dd>
                    </div>
                  ))}
                </dl>
                <MetricTable title="Top queries" rows={analytics.data.queries} />
                <MetricTable title="Top pages" rows={analytics.data.pages} />
              </>
            ) : (
              <p className="text-sm text-slate-500">Loading Search Console…</p>
            )}

            <form
              className="flex flex-col gap-2 sm:flex-row"
              onSubmit={(event) => {
                event.preventDefault();
                void inspectUrl({ url: url.trim() });
              }}
            >
              <label className="sr-only" htmlFor="seo-inspect-url">
                URL to inspect
              </label>
              <input
                id="seo-inspect-url"
                type="url"
                required
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                className="w-full rounded-xl border-2 border-brand-900/10 px-4 py-2.5 text-sm outline-none focus:border-brand-600"
              />
              <button
                type="submit"
                disabled={inspectState.isLoading || !data?.searchConsoleConfigured}
                className="rounded-full bg-brand-900 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                Inspect URL
              </button>
            </form>
            {inspectState.isError ? (
              <p className="text-sm text-red-700">
                {getFetchErrorMessage(
                  inspectState.error as {
                    status?: number | string;
                    data?: unknown;
                    error?: string;
                  },
                  "URL inspection failed.",
                )}
              </p>
            ) : null}
            {inspectState.data ? (
              <dl className="grid gap-2 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-slate-500">Verdict</dt>
                  <dd>{inspectState.data.verdict ?? "Unknown"}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Coverage</dt>
                  <dd>{inspectState.data.coverageState ?? "Unknown"}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Indexing</dt>
                  <dd>{inspectState.data.indexingState ?? "Unknown"}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Last crawl</dt>
                  <dd>{inspectState.data.lastCrawlTime ?? "Unknown"}</dd>
                </div>
              </dl>
            ) : null}
          </div>
        </AdminPanel>
      </div>

      <p className="mt-6 text-sm text-slate-500">
        Merchant Center feed:{" "}
        <a
          className="font-semibold text-brand-800 underline"
          href="/feeds/google-shopping.xml"
        >
          /feeds/google-shopping.xml
        </a>
      </p>
    </div>
  );
}

function MetricTable({
  title,
  rows,
}: {
  title: string;
  rows: { key: string; clicks: number; impressions: number; position: number }[];
}) {
  if (rows.length === 0) {
    return <p className="text-sm text-slate-500">No {title.toLowerCase()} yet.</p>;
  }
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-brand-950">{title}</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="py-2 pr-3 font-semibold">Name</th>
              <th className="py-2 pr-3 font-semibold">Clicks</th>
              <th className="py-2 pr-3 font-semibold">Impressions</th>
              <th className="py-2 font-semibold">Position</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} className="border-t border-slate-100">
                <td className="max-w-xs truncate py-2 pr-3">{row.key}</td>
                <td className="py-2 pr-3">{formatNumber(row.clicks)}</td>
                <td className="py-2 pr-3">{formatNumber(row.impressions)}</td>
                <td className="py-2">{formatNumber(row.position)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
