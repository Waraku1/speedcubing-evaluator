import { Text } from "@/components/i18n/Locale";
import type { Metadata } from "next";

import { SavedAnalysesManager } from "../../components/saved/SavedAnalysesManager";
import { SavedPageHeader } from "../../components/saved/SavedPageHeader";
import { getAuthUserV1 } from "../../lib/auth/getAuthUserV1";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Saved analyses · AES",
  description: "Open and manage private AES analysis snapshots.",
};

export default async function SavedAnalysesPage() {
  const authUser = await getAuthUserV1();
  return (
    <>
      <a className="skip-link" href="#saved-main"><Text id="ui.skipSaved" /></a>
      <SavedPageHeader authUser={authUser} />
      <main className="app-main" id="saved-main" tabIndex={-1}>
        {authUser === null ? (
          <div className="app-error">
            <h2><Text id="ui.signInSaved" /></h2>
            <p><Text id="ui.privateSnapshot" /></p>
          </div>
        ) : (
          <SavedAnalysesManager />
        )}
      </main>
    </>
  );
}
