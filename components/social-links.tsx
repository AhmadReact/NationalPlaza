import { SOCIAL_LINKS, type SocialNetwork } from "@/lib/social";

const iconClass = "h-4 w-4";

function SocialIcon({
  network,
  className = iconClass,
}: {
  network: SocialNetwork;
  className?: string;
}) {
  if (network === "youtube") {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.5 31.5 0 0 0 0 12a31.5 31.5 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.5 31.5 0 0 0 24 12a31.5 31.5 0 0 0-.5-5.8zM9.8 15.5v-7l6.3 3.5-6.3 3.5z" />
      </svg>
    );
  }

  if (network === "tiktok") {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d="M14.5 3c.4 2.6 1.9 4.4 4.5 4.7v3.1c-1.5 0-2.9-.5-4.1-1.3v6.7A6.2 6.2 0 1 1 8.2 10v3.2a3.1 3.1 0 1 0 2.2 3V3h4.1z" />
      </svg>
    );
  }

  if (network === "facebook") {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d="M14 9h3V6h-3c-2.2 0-4 1.8-4 4v2H8v3h2v7h3v-7h2.6L16 12h-3V10c0-.6.4-1 1-1z" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function SocialLinks({
  tone = "dark",
  size = "md",
}: {
  tone?: "dark" | "light";
  size?: "sm" | "md";
}) {
  const buttonSize = size === "sm" ? "size-8" : "size-10";
  const iconSize = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4";
  const toneClass =
    tone === "dark"
      ? "border-white/15 bg-white/5 text-white/80 hover:border-gold-400/60 hover:bg-gold-400 hover:text-brand-950"
      : "border-slate-200 bg-white text-brand-900 hover:border-brand-300 hover:bg-brand-50";

  return (
    <ul className="flex flex-wrap items-center gap-2">
      {SOCIAL_LINKS.map((link) => (
        <li key={link.id}>
          <a
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`National Electronics on ${link.label}`}
            className={`grid ${buttonSize} place-items-center rounded-full border transition-colors ${toneClass}`}
          >
            <SocialIcon network={link.id} className={iconSize} />
          </a>
        </li>
      ))}
    </ul>
  );
}
