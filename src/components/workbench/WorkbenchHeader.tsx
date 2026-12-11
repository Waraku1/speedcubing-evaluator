import Link from "next/link";

import { AccountControl } from "../auth/AccountControl";
import type { AuthUserV1 } from "../../lib/auth/authV1";
import styles from "./workbench.module.css";

const tools = [["/", "Evaluate"], ["/solver", "Solver"], ["/detect", "Scanner"], ["/library", "Library"]] as const;
const research = [["/research", "Research"], ["/demo", "Demo"]] as const;
const account = [["/saved", "Saved"], ["/logs", "Procedures"]] as const;

export function WorkbenchHeader({
  authUser,
  callbackUrl = "/",
}: Readonly<{ authUser: AuthUserV1 | null; callbackUrl?: string }>) {
  function navigation([href, label]: typeof tools[number] | typeof research[number] | typeof account[number]) {
    const active = href === callbackUrl || (href !== "/" && callbackUrl.startsWith(href + "/"));
    return <Link key={href} href={href} prefetch={href === "/detect" ? false : undefined} aria-current={active ? "page" : undefined}>{label}</Link>;
  }
  return <header className={styles.header}>
    <div className={styles.headerInner}>
      <div className={styles.brandBlock} lang="en">
        <Link aria-label="AES home" className={styles.pageTitle} href="/">AES</Link>
      </div>
      <nav aria-label="Primary" className={styles.primaryNav} lang="en">
        <div className={styles.toolLinks}>{tools.map(navigation)}</div>
        <div className={styles.researchLinks} role="group" aria-label="Research and demo">{research.map(navigation)}</div>
        <div className={styles.recordLinks} role="group" aria-label="Account records">{account.map(navigation)}</div>
      </nav>
      <div className={styles.accountRow} lang="en">
        <span className={styles.accountLabel}>Account</span>
        <AccountControl authUser={authUser} callbackUrl={callbackUrl} />
      </div>
    </div>
  </header>;
}
