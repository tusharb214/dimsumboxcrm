import { FranchiseProduct, ProductOptionGroup } from '../../../types/pos';

const bySortOrder = (a: { sortOrder: number; id: number }, b: { sortOrder: number; id: number }) =>
  a.sortOrder - b.sortOrder || a.id - b.id;

// Groups that can be shown in billing: only active choices, sorted, and no empty groups.
export const usableOptionGroups = (product: FranchiseProduct): ProductOptionGroup[] =>
  (product.optionGroups ?? [])
    .map((group) => ({
      ...group,
      options: group.options.filter((o) => o.active).sort(bySortOrder),
    }))
    .filter((group) => group.options.length > 0);

export const hasOptionSteps = (product: FranchiseProduct): boolean =>
  usableOptionGroups(product).length > 0;

// Ordered list of steps for the current selections (groupId -> optionId).
// Root groups come first; a follow-up group is inserted right after the step
// whose chosen option it depends on.
export const visibleSteps = (
  groups: ProductOptionGroup[],
  selections: Record<number, number>
): ProductOptionGroup[] => {
  const result: ProductOptionGroup[] = [];
  const visited = new Set<number>();

  const childrenOf = (parentOptionId: number | null) =>
    groups.filter((g) => (g.parentOptionId ?? null) === parentOptionId).sort(bySortOrder);

  const walk = (list: ProductOptionGroup[]) => {
    list.forEach((group) => {
      if (visited.has(group.id)) return; // guards against a misconfigured cycle
      visited.add(group.id);
      result.push(group);
      const chosen = selections[group.id];
      if (chosen !== undefined) walk(childrenOf(chosen));
    });
  };

  walk(childrenOf(null));
  return result;
};

// Drops selections for steps that are no longer on the chosen path.
export const pruneSelections = (
  groups: ProductOptionGroup[],
  selections: Record<number, number>
): Record<number, number> => {
  const steps = visibleSteps(groups, selections);
  const pruned: Record<number, number> = {};
  steps.forEach((group) => {
    if (selections[group.id] !== undefined) pruned[group.id] = selections[group.id];
  });
  return pruned;
};