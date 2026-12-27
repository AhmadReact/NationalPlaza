import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { PolicyCard, PolicyShell } from "@/components/policy-shell";
import {
  SITE_PHONE,
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  getSiteUrl,
} from "@/lib/seo";

const faqs = [
  {
    id: "location",
    question: "Where is National Electronics?",
    answer:
      "National Electronics is at Thana Bazar, Arifwala, Pakistan. Call or WhatsApp +92 334 4376840, or email info@nationaleshop.com.",
  },
  {
    id: "delivery",
    question: "Do you deliver?",
    answer:
      "Yes. We deliver across Pakistan, typically in 3–5 days. Shipping is paid, and the charge is confirmed at checkout.",
  },
  {
    id: "payment",
    question: "How can I pay?",
    answer: "You can pay by cash on delivery, card, or bank transfer.",
  },
  {
    id: "refunds",
    question: "Can I get a cash refund?",
    answer:
      "No. National Electronics does not give cash refunds. Eligible products can be exchanged under the return policy.",
  },
  {
    id: "exchange",
    question: "What are the exchange rules?",
    answer:
      "An exchange needs the original invoice and the product in the condition it was sold, with complete original packing. Used products are not exchanged, and an exchange stays in the same category. After 14 days, 15% of the amount is deducted. No exchange is possible after 2 months. Items on promotion cannot be exchanged. A hob or hood with a size issue can be exchanged without deduction for 2 months.",
  },
  {
    id: "start-exchange",
    question: "How do I start an exchange?",
    answer:
      "Contact us by phone or WhatsApp on +92 334 4376840, or visit the store in Thana Bazar, Arifwala, before sending anything back. Items returned without prior contact are not accepted.",
  },
  {
    id: "track-order",
    question: "How do I track an order?",
    answer:
      "Open the Track Order page and enter the order number plus the email used at checkout. No account is required.",
  },
  {
    id: "warranty",
    question: "Do products include a warranty?",
    answer: "Products include the official brand warranty.",
  },
];

export const metadata: Metadata = {
  title: "FAQs",
  description:
    "Delivery, payment, exchange, and order tracking answers for National Electronics in Arifwala, Pakistan.",
  alternates: { canonical: "/policies/faq" },
};

export default function FaqPage() {
  const origin = getSiteUrl();

  return (
    <>
      <JsonLd data={buildFaqJsonLd(faqs)} />
      <JsonLd
        data={buildBreadcrumbJsonLd(origin, [
          { name: "Home", path: "/" },
          { name: "FAQs", path: "/policies/faq" },
        ])}
      />
      <PolicyShell
        eyebrow="Help"
        updatedLabel={null}
        title="Frequently asked questions"
        intro="Answers about delivery across Pakistan in 3–5 days, payment, exchanges, and tracking an order from National Electronics in Arifwala."
        contactPrompt="Need a person?"
      >
        {faqs.map((item, index) => (
          <PolicyCard
            key={item.id}
            id={item.id}
            number={String(index + 1).padStart(2, "0")}
            title={item.question}
          >
            <p>{item.answer}</p>
            {item.id === "track-order" ? (
              <p>
                <Link href="/track-order" className="font-semibold text-brand-700 hover:underline">
                  Track an order
                </Link>
              </p>
            ) : null}
            {item.id === "exchange" ? (
              <p>
                <Link
                  href="/policies/refund-policy"
                  className="font-semibold text-brand-700 hover:underline"
                >
                  Read the return and refund policy
                </Link>
              </p>
            ) : null}
            {item.id === "location" ? (
              <p>
                <a href={`tel:${SITE_PHONE.replace(/[^\d+]/g, "")}`} className="font-semibold text-brand-700 hover:underline">
                  {SITE_PHONE}
                </a>
              </p>
            ) : null}
          </PolicyCard>
        ))}
      </PolicyShell>
    </>
  );
}
