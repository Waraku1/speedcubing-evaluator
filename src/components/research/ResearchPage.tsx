import Link from "next/link";
import type { ReactNode } from "react";
import { getAuthUserV1 } from "../../lib/auth/getAuthUserV1";
import { WorkbenchHeader } from "../workbench/WorkbenchHeader";
import styles from "./research.module.css";

const links = [["/research", "研究概要"], ["/research/benchmarks", "ベンチマーク"], ["/demo", "ガイド付きデモ"]] as const;
type ResearchPath = (typeof links)[number][0];

export async function ResearchPage({ path, children }: { path: ResearchPath; children: ReactNode }) {
  const authUser = await getAuthUserV1();
  return <>
    <a className="skip-link" href="#research-main">本文へ移動</a>
    <WorkbenchHeader authUser={authUser} callbackUrl={path} />
    <main id="research-main" className={styles.main} tabIndex={-1}>
      <nav aria-label="研究とデモ" className={styles.localNav}>
        {links.map(([href, label]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>{label}</Link>)}
      </nav>
      {children}
    </main>
  </>;
}

export function EvidenceTable({ caption, headings, children }: {
  caption: string; headings: readonly string[]; children: ReactNode;
}) {
  return <div className={styles.tableScroll} role="region" aria-label={caption} tabIndex={0}>
    <table className={styles.table}>
      <caption>{caption}</caption>
      <thead><tr>{headings.map(heading => <th key={heading} scope="col">{heading}</th>)}</tr></thead>
      <tbody>{children}</tbody>
    </table>
  </div>;
}
