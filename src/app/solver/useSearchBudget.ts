"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_BUDGET, PRODUCT_BUDGETS, type ProductBudget } from "@/lib/cfop-solver/timeBudget";

const KEY = "aes.searchBudget.v1";
const EVENT = "aes:search-budget";
let memo: {raw?: string | null; value: ProductBudget} = {value: DEFAULT_BUDGET};

function snapshot() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw !== memo.raw) {
      const saved = raw ? JSON.parse(raw) as Partial<ProductBudget> : DEFAULT_BUDGET;
      const preset = saved.preset === "custom" || (saved.preset && Object.hasOwn(PRODUCT_BUDGETS, saved.preset))
        ? saved.preset : "standard";
      const seconds = typeof saved.seconds === "number" && Number.isFinite(saved.seconds)
        ? Math.max(1, Math.min(120, Math.round(saved.seconds))) : 6;
      memo = {raw, value: {preset, seconds}};
    }
  } catch { /* The current in-memory preference still works when storage is unavailable. */ }
  return memo.value;
}
function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(EVENT, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(EVENT, listener);
  };
}

export function useSearchBudget() {
  const value = useSyncExternalStore(subscribe, snapshot, () => DEFAULT_BUDGET);
  function update(next: ProductBudget) {
    const raw = JSON.stringify(next);
    memo = {raw, value: next};
    try { localStorage.setItem(KEY, raw); } catch { /* Memory fallback. */ }
    window.dispatchEvent(new Event(EVENT));
  }
  return [value, update] as const;
}
