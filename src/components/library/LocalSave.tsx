"use client";

import Link from "next/link";
import { useState } from "react";
import { Text } from "@/components/i18n/Locale";
import type { MessageKey } from "@/lib/i18n/messages";
import { saveLocalRecord } from "@/lib/local-library/storage";
import type { LocalRecord } from "@/lib/local-library/records";

export function LocalSave({ label, create }: { label: MessageKey; create: () => LocalRecord }) {
  const [saved, setSaved] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(false);
  return <div className="local-save">
    <button type="button" disabled={busy} onClick={async () => {
      setBusy(true);
      setFailure(false);
      try { setSaved(await saveLocalRecord(create())); }
      catch { setFailure(true); }
      finally { setBusy(false); }
    }}><Text id={label} /></button>
    {failure && <p role="alert"><Text id="local.storageError" /></p>}
    {saved && <p role="status"><Text id="local.saved" />{" "}
      <Link href={`/library#${saved}`}><Text id="ui.openLibrary" /></Link>
    </p>}
  </div>;
}
