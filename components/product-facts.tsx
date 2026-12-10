import type { ProductFaq } from "@/lib/product-search-content";

export function ProductFacts({
  specsHeading,
  faqHeading,
  specs,
  faqs,
}: {
  specsHeading: string;
  faqHeading: string;
  specs: [string, string][];
  faqs: ProductFaq[];
}) {
  if (specs.length === 0 && faqs.length === 0) return null;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 pb-4">
      {specs.length > 0 ? (
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <h2 className="font-display text-xl font-extrabold tracking-tight text-brand-950 sm:text-2xl">
            {specsHeading}
          </h2>
          <dl className="mt-4 grid gap-x-10 sm:grid-cols-2">
            {specs.map(([label, value]) => (
              <div
                key={label}
                className="flex items-center justify-between gap-4 border-b border-slate-100 py-3.5"
              >
                <dt className="text-sm font-semibold text-slate-500">{label}</dt>
                <dd className="text-right text-sm font-bold text-brand-950">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {faqs.length > 0 ? (
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <h2 className="font-display text-xl font-extrabold tracking-tight text-brand-950 sm:text-2xl">
            {faqHeading}
          </h2>
          <div className="mt-4 divide-y divide-slate-100">
            {faqs.map((faq) => (
              <div key={faq.question} className="py-4">
                <h3 className="text-sm font-bold text-brand-950">{faq.question}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {faq.answer}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
