"use client";

import type { ReactNode } from "react";
import { useLocale } from "@/components/i18n/Locale";
import type { MessageKey } from "@/lib/i18n/messages";
import styles from "./research.module.css";

export function EvidenceTable({ caption, headings, children }: {
  caption: MessageKey; headings: readonly (MessageKey | "P95")[]; children: ReactNode;
}) {
  const { t } = useLocale();
  return <div className={styles.tableScroll} role="region" aria-label={t(caption)} tabIndex={0}>
    <table className={styles.table}>
      <caption>{t(caption)}</caption>
      <thead><tr>{headings.map(heading => <th key={heading} scope="col">{heading === "P95" ? heading : t(heading)}</th>)}</tr></thead>
      <tbody>{children}</tbody>
    </table>
  </div>;
}
