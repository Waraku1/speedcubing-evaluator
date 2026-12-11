"use client";

import Link from "next/link";
import type { MouseEvent } from "react";
import { AccountControl } from "../auth/AccountControl";
import { HelpControl } from "../help/HelpControl";
import { useLocale } from "../i18n/Locale";
import type { AuthUserV1 } from "../../lib/auth/authV1";
import type { MessageKey } from "@/lib/i18n/messages";
import styles from "./workbench.module.css";

const tools = [["/", "nav.evaluate"], ["/solver", "nav.solver"], ["/detect", "nav.scanner"], ["/library", "nav.library"]] as const;
const research = [["/research", "nav.research"], ["/demo", "nav.demo"]] as const;
const account = [["/saved", "nav.saved"], ["/logs", "nav.procedures"]] as const;

export function WorkbenchHeader({ authUser, callbackUrl = "/" }: Readonly<{ authUser: AuthUserV1 | null; callbackUrl?: string }>) {
  const { t, language, setLanguage } = useLocale();
  // A scanner failure must not trap users behind an unfinished SPA transition.
  // Use native document navigation when leaving Scanner, after synchronous
  // cancellation has been requested. Modified clicks retain normal link behavior.
  function leaveScanner(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey ||
        event.ctrlKey || event.shiftKey || event.altKey) return;
    const destination = event.currentTarget.href;
    event.preventDefault();
    window.dispatchEvent(new Event("aes:scanner-exit"));
    window.location.assign(destination);
  }
  function navigation([href, label]: readonly [string, MessageKey]) {
    const active = href === callbackUrl || (href !== "/" && callbackUrl.startsWith(href + "/"));
    return <Link key={href} href={href} prefetch={href === "/detect" || callbackUrl === "/detect" ? false : undefined} onClick={callbackUrl === "/detect" && href !== "/detect" ? leaveScanner : undefined} aria-current={active ? "page" : undefined}>{t(label)}</Link>;
  }
  return <header className={styles.header}>
    <div className={styles.headerInner}>
      <div className={styles.brandBlock}>
        <Link aria-label={t("nav.home")} className={styles.pageTitle} href="/" prefetch={callbackUrl === "/detect" ? false : undefined} onClick={callbackUrl === "/detect" ? leaveScanner : undefined}>AES</Link>
      </div>
      <nav aria-label={t("nav.primary")} className={styles.primaryNav}>
        <div className={styles.toolLinks}>{tools.map(navigation)}</div>
        <div className={styles.researchLinks}>{research.map(navigation)}</div>
        <div className={styles.recordLinks}>{account.map(navigation)}</div>
      </nav>
      <div className={styles.accountRow}>
        <div role="group" aria-label={t("nav.language")} className={styles.languages}>
          <button type="button" lang="ja" aria-label="日本語" aria-pressed={language === "ja"} onClick={() => setLanguage("ja")}>JA</button>
          <button type="button" lang="en" aria-label="English" aria-pressed={language === "en"} onClick={() => setLanguage("en")}>EN</button>
        </div>
        <HelpControl path={callbackUrl} />
        <AccountControl authUser={authUser} callbackUrl={callbackUrl} />
      </div>
    </div>
  </header>;
}
