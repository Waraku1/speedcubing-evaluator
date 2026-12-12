import type { ReactNode } from "react";
import { Text } from "@/components/i18n/Locale";
import { WorkbenchHeader } from "@/components/workbench/WorkbenchHeader";
import { getAuthUserV1 } from "@/lib/auth/getAuthUserV1";

export async function NoticePage({ path, children }: { path: "/privacy" | "/licenses"; children: ReactNode }) {
  const title = path === "/privacy" ? "release.privacy" : "release.licenses";
  return <>
    <a className="skip-link" href="#notice-main"><Text id={title} /></a>
    <WorkbenchHeader authUser={await getAuthUserV1()} callbackUrl={path} />
    <main id="notice-main" className="app-main notice-content" tabIndex={-1}>
      <h1><Text id={title} /></h1>
      {children}
    </main>
  </>;
}
