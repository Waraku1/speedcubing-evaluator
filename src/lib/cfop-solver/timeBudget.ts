export const LEGACY_SEARCH_BUDGET = { standard: 2_400, deep: 15_000 } as const;
export const PRODUCT_BUDGETS = { quick: 2_400, standard: 6_000, deep: 30_000, extended: 120_000 } as const;
export type BudgetPreset = keyof typeof PRODUCT_BUDGETS | "custom";
export const DEFAULT_BUDGET = { preset: "standard" as BudgetPreset, seconds: 6 };
export type ProductBudget = typeof DEFAULT_BUDGET;

export function productBudgetMilliseconds(budget: ProductBudget): number {
  return budget.preset === "custom" ? Math.max(1, Math.min(120, budget.seconds)) * 1_000 : PRODUCT_BUDGETS[budget.preset];
}

export function resolveEngineBudget(depth: keyof typeof LEGACY_SEARCH_BUDGET, override: number | undefined, legacy: number) {
  if (override === undefined) return Math.max(0, Math.min(LEGACY_SEARCH_BUDGET[depth], legacy));
  if (!Number.isInteger(override) || override < 1_000 || override > 120_000) throw new RangeError("Search duration must be 1–120 seconds.");
  return override;
}
