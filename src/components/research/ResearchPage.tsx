import { Text } from "@/components/i18n/Locale";
import Link from "next/link";
import type { ReactNode } from "react";
import { getAuthUserV1 } from "../../lib/auth/getAuthUserV1";
import { WorkbenchHeader } from "../workbench/WorkbenchHeader";
import styles from "./research.module.css";

const links = [["/research", "page.research"], ["/research/benchmarks", "page.benchmarks"], ["/demo", "page.demo"]] as const;
type ResearchPath = (typeof links)[number][0];

export async function ResearchPage({ path, children }: { path: ResearchPath; children: ReactNode }) {
  const authUser = await getAuthUserV1();
  return <>
    <a className="skip-link" href="#research-main"><Text id="ui.skipResearch" /></a>
    <WorkbenchHeader authUser={authUser} callbackUrl={path} />
    <main id="research-main" className={styles.main} tabIndex={-1}>
      <nav aria-label="研究とデモ" className={styles.localNav}>
        {links.map(([href, label]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined}><Text id={label} /></Link>)}
      </nav>
      {children}
    </main>
  </>;
}
