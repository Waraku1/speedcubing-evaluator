import { Text } from "@/components/i18n/Locale";
import type { Metadata } from "next";

import { ProcedureLogsManager } from "../../components/procedures/ProcedureLogsManager";
import { WorkbenchHeader } from "../../components/workbench/WorkbenchHeader";
import { getAuthUserV1 } from "../../lib/auth/getAuthUserV1";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Saved procedures · AES",
  description: "Open and manage private AES verified move procedures.",
};

export default async function ProcedureLogsPage() {
  const authUser = await getAuthUserV1();
  return (
    <>
      <a className="skip-link" href="#procedure-logs-main"><Text id="ui.skipProcedures" /></a>
      <WorkbenchHeader authUser={authUser} callbackUrl="/logs" />
      <main className="app-main" id="procedure-logs-main" tabIndex={-1}>
        {authUser === null ? (
          <div className="app-error">
            <h2><Text id="ui.signInProcedures" /></h2>
            <p><Text id="ui.privateProcedureAccount" /></p>
          </div>
        ) : (
          <ProcedureLogsManager />
        )}
      </main>
    </>
  );
}
