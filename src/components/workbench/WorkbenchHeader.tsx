"use client";

import Link from "next/link";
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
  function navigation([href, label]: readonly [string, MessageKey]) {
    const active = href === callbackUrl || (href !== "/" && callbackUrl.startsWith(href + "/"));
    return <Link key={href} href={href} prefetch={href === "/detect" ? false : undefined} aria-current={active ? "page" : undefined}>{t(label)}</Link>;
  }
  return <header className={styles.header}>
    <div className={styles.headerInner}>
      <div className={styles.brandBlock}>
        <Link aria-label={t("nav.home")} className={styles.pageTitle} href="/">AES</Link>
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
