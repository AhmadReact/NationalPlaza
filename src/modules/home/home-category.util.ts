export type CategoryParentRow = {
  id: string;
  parentId: string | null;
};

/**
 * Returns `rootId` plus every descendant in `categories`, breadth-first.
 * `categories` should already be filtered to active, non-deleted rows.
 */
export function collectCategoryAndDescendantIds(
  rootId: string,
  categories: CategoryParentRow[],
): string[] {
  const childrenByParent = new Map<string, string[]>();

  for (const category of categories) {
    if (!category.parentId) {
      continue;
    }
    const siblings = childrenByParent.get(category.parentId) ?? [];
    siblings.push(category.id);
    childrenByParent.set(category.parentId, siblings);
  }

  const ids: string[] = [];
  const seen = new Set<string>();
  const queue = [rootId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (seen.has(current)) {
      continue;
    }
    seen.add(current);
    ids.push(current);

    const children = childrenByParent.get(current);
    if (children) {
      queue.push(...children);
    }
  }

  return ids;
}
