import Link from "next/link";

function pageHref(pathname: string, page: number): string {
  return page <= 1 ? pathname : `${pathname}?page=${page}`;
}

function pageWindow(page: number, totalPages: number): number[] {
  const start = Math.max(1, page - 2);
  const end = Math.min(totalPages, start + 4);
  const first = Math.max(1, end - 4);
  const pages: number[] = [];
  for (let current = first; current <= end; current += 1) pages.push(current);
  return pages;
}

const linkClass =
  "inline-flex min-h-10 min-w-10 items-center justify-center rounded-full border border-slate-200 bg-white px-3 text-sm font-semibold text-brand-900 hover:border-brand-700 hover:bg-brand-50";

export function CollectionPagination({
  pathname,
  page,
  totalPages,
}: {
  pathname: string;
  page: number;
  totalPages: number;
}) {
  if (totalPages <= 1) return null;
  const current = Math.min(Math.max(page, 1), totalPages);

  return (
    <nav
      aria-label="Pagination"
      className="mt-8 flex flex-wrap items-center justify-center gap-2"
    >
      {current > 1 ? (
        <Link
          rel="prev"
          href={pageHref(pathname, current - 1)}
          className={linkClass}
        >
          Previous
        </Link>
      ) : null}
      {pageWindow(current, totalPages).map((number) => (
        <Link
          key={number}
          href={pageHref(pathname, number)}
          aria-current={number === current ? "page" : undefined}
          className={
            number === current
              ? "inline-flex min-h-10 min-w-10 items-center justify-center rounded-full bg-brand-900 px-3 text-sm font-semibold text-white"
              : linkClass
          }
        >
          {number}
        </Link>
      ))}
      {current < totalPages ? (
        <Link
          rel="next"
          href={pageHref(pathname, current + 1)}
          className={linkClass}
        >
          Next
        </Link>
      ) : null}
    </nav>
  );
}
