"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { useLocale } from "@/components/i18n/Locale";
import { scannerAvailable } from "@/lib/release/scannerAsset";
import { helpForPath, helpSections, helpTitleKeys } from "@/lib/i18n/help";
import "./help.css";

export function HelpControl({ path }: { path: string }) {
  const { t } = useLocale();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const dialogId = useId();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const dialog = panel.current;
    const trigger = button.current;
    if (!dialog || !open) return;
    const narrower = matchMedia("(max-width: 767px)");
    function show() {
      if (!dialog) return;
      if (dialog.open) dialog.close();
      if (narrower.matches) dialog.showModal();
      else dialog.show();
      dialog.querySelector("button")?.focus();
    }
    show();
    narrower.addEventListener("change", show);
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && !narrower.matches) setOpen(false);
    }
    window.addEventListener("keydown", escape);
    return () => {
      narrower.removeEventListener("change", show);
      window.removeEventListener("keydown", escape);
      if (dialog.open) dialog.close();
      trigger?.focus();
    };
  }, [open]);

  const guideAnchors: Record<string,string> = {"quick-start":"input", complete:"search", storage:"library", models:"comparison", troubleshooting:"search"};
  const sections = helpForPath(path).filter(topic => scannerAvailable || topic !== "scanner").map(topic => helpSections.find(section => section.id === topic)!);
  return <>
    <button ref={button} className="header-help" type="button" aria-label={t("guide.open")}
      aria-expanded={open} aria-controls={dialogId} onClick={() => setOpen(value => !value)}>{t("nav.help")}</button>
    <dialog className="contextual-help" id={dialogId}
      ref={panel} aria-labelledby={heading} onCancel={event => { event.preventDefault(); setOpen(false); }}>
      <div className="contextual-help-heading">
        <h2 id={heading}>{t("nav.help")}</h2>
        <button type="button" onClick={() => setOpen(false)}>{t("common.close")}</button>
      </div>
      {sections.map(section => <details key={section.id} open={section === sections[0] || undefined}>
        <summary>{t(helpTitleKeys[section.id])}</summary>
        {section.items.map(item => <p key={item}>{t(item)}</p>)}
        <Link href={`/help#${guideAnchors[section.id] ?? section.id}`} onClick={() => setOpen(false)}>{t("guide.details")}</Link>
      </details>)}
    </dialog>
  </>;
}
