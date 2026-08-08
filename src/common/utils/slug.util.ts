/**
 * Convert a display name into a URL-safe slug.
 * Example: "Men's Shoes & Bags" → "mens-shoes-bags"
 */
export function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

/**
 * Build a unique-ish slug suffix for soft-deleted records so the original
 * slug can be reused by a new category.
 */
export function softDeletedSlug(slug: string, id: string): string {
  const base = slug.replace(/-deleted-[a-f0-9-]+$/i, '');
  const shortId = id.replace(/-/g, '').slice(0, 8);
  return `${base}-deleted-${shortId}`.slice(0, 200);
}
