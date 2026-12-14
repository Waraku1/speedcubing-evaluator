"use client";

import { CubeNet } from "@/components/cube/CubeNet";
import { useLocale } from "@/components/i18n/Locale";
import { caseSources, type CaseClassification } from "@/lib/cfop-cases/recognition";
import type { CubeFace } from "@/lib/cube/executionNotation";
import type { Translate } from "@/lib/i18n/messages";

export function caseName(classification: CaseClassification, t: Translate) {
  switch (classification.kind) {
    case "not-applicable": return t("case.na");
    case "skip": return t("case.skip", { phase: classification.phase });
    case "auf": return t("case.auf");
    case "f2l": return `AES F2L ${classification.number}`;
    case "extraction": return t("case.extract");
    case "named": return `${classification.phase} ${classification.name}`;
  }
}

export function CaseDetail({ classification, state, frame }: {
  classification: CaseClassification; state: string; frame?: Record<CubeFace, CubeFace>;
}) {
  const { t } = useLocale();
  return <details className="case-detail">
    <summary>{caseName(classification, t)}</summary>
    {"corner" in classification && <p>{t("case.pieces", classification)}</p>}
    <CubeNet state={state} frame={frame} label={t("case.diagram")} />
    {classification.kind === "named" && <a href={classification.phase === "PLL" ? caseSources.pll : caseSources.oll}>J Perm · {classification.phase}</a>}
  </details>;
}
