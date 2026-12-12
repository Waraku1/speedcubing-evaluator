"use client";
import { Text, useLocale } from "@/components/i18n/Locale";

import Link from "next/link";
import { useState } from "react";
import { CubeNet } from "@/components/cube/CubeNet";
import { DraftValidationMessage } from "@/components/cube/CubeValidationSummary";
import { CubeNetEditor } from "@/components/cube/CubeNetEditor";
import { assertPhysicallySolvableCubeFaceletsV1 } from "@/lib/cube/cubeFaceletValidationV1";
import { centerKey } from "@/lib/goal-search/physical";
import { validateCubeDraftV1, updateCubeDraftTokenV1, type CubeDraftTokenV1 } from "@/lib/ui/cubeDraftV1";
import { scannerAvailable } from "@/lib/release/scannerAsset";
import { generateScramble, type SolverInput, type SolverMethod } from "@/lib/ui/solverInput";

export type InputMode = "scramble" | "editor" | "scanner" | "facelets";
export type InputDraft = SolverInput & { entry: InputMode; scramble: string; edited: boolean };
const modes = [
  ["scramble", "Scramble"], ["editor", "ステッカー編集"], ["scanner", "Scanner"], ["facelets", "Facelets"],
] as const;

export function SolverInputPanel({ method, draft, onChange, disabled }: {
  method: SolverMethod; draft: InputDraft; onChange: (change: Partial<InputDraft>, commit?: boolean) => void; disabled: boolean;
}) {
  const { t: localize } = useLocale();
  const [preview, setPreview] = useState<ReturnType<typeof generateScramble> | null>(null);
  const [error, setError] = useState("");
  const [token, setToken] = useState<CubeDraftTokenV1>("N");
  const [activeSticker, setActiveSticker] = useState(0);
  const state = draft.facelets.trim().toUpperCase();
  const canEdit = /^[URFDLBN]{54}$/.test(state) && centerKey(state) === "URFDLB" && draft.basis === "canonical";
  const stickers = canEdit ? state.split("") as CubeDraftTokenV1[] : [];
  const validation = canEdit ? validateCubeDraftV1(stickers) : null;
  const frameKey = `${draft.down}/${draft.front}/${draft.basis}/${draft.scramble}`;
  const [previewFrame, setPreviewFrame] = useState("");
  const currentPreview = frameKey === previewFrame ? preview : null;
  const basisLabel = localize(`copy.basis.${method === "cfop" ? "canonical" : draft.basis}`);
  function generate() {
    try {
      setPreview(generateScramble(draft.scramble, draft, method));
      setPreviewFrame(frameKey);
      setError("");
    } catch (cause) {
      setPreview(null);
      setError(cause instanceof Error ? cause.message : "スクランブルを確認してください。");
    }
  }

  return <section className="solver-panel input-panel" aria-labelledby="solver-input-title">
    <div className="panel-heading"><h2 id="solver-input-title"><Text id="ui.cubeInput" /></h2><p><Text id="ui.basisPrefix" />{" "}{basisLabel}</p></div>
    <fieldset className="solver-inputs" disabled={disabled}>
      <legend className="sr-only"><Text id="ui.inputMode" /></legend>
      <div className="input-modes">{modes.filter(([id]) => id !== "scanner" || scannerAvailable || draft.entry === id).map(([id]) => <label key={id}>
        <input type="radio" name="solver-input-mode" value={id} checked={draft.entry === id} onChange={() => {
          setError(""); setPreview(null); onChange({ entry: id });
        }} /><span>{localize(`copy.input.${id}`)}</span>
      </label>)}</div>
      <details className="input-context-help"><summary><Text id="guide.input" /></summary>
        <p><Text id="guide.input.basis" /></p>
        <p><Text id="guide.input.unknown" /></p>
      </details>
      {draft.entry === "scramble" && <>
        <label><span><Text id="ui.scrambleNotation" /></span><textarea rows={2} spellCheck={false} autoCapitalize="off"
          placeholder="R U R' U2" value={draft.scramble} onChange={event => {
            setError(""); setPreview(null); onChange({ scramble: event.target.value, edited: true });
          }} aria-describedby="scramble-help" /></label>
        <p id="scramble-help" className="small-note"><Text id="ui.scrambleHelp" /></p>
        <div className="search-controls">
          <button type="button" onClick={generate}><Text id="ui.preview" /></button>
          <button type="button" disabled={!currentPreview} onClick={() => {
            if (currentPreview) {
              onChange({ facelets: currentPreview.facelets, edited: true }, true);
              setPreview(null);
              setError("");
            }
          }}><Text id="ui.applyScramble" /></button>
        </div>
        {currentPreview && <div className="scramble-preview" data-testid="scramble-preview">
          <p className="mono">{currentPreview.notation}</p>
          <CubeNet state={currentPreview.physical} label={localize("ui.scrambleCube")} />
          <p><Text id="ui.previewCenters" />{" "}<code>{currentPreview.centers}</code></p>
          {currentPreview.physical !== currentPreview.facelets && <p className="small-note"><Text id="ui.scrambleNormalize" /></p>}
        </div>}
      </>}
      {draft.entry === "editor" && (canEdit ? <>
        <CubeNetEditor draft={stickers} selectedToken={token} activeStickerIndex={activeSticker} disabled={disabled}
          onSelectToken={setToken} onActivateSticker={setActiveSticker} paletteName="solver-sticker-palette"
          onEditSticker={(index, color) => onChange({ facelets: updateCubeDraftTokenV1(stickers, index, color).join(""), edited: true }, true)} />
        <p role="status">{validation && <DraftValidationMessage validation={validation} />}</p>
      </> : <div className="solver-note">
        <p><Text id="ui.editorCannotEdit" /></p>
        <p><Text id="ui.editorAlternatives" /></p>
      </div>)}
      {draft.entry === "scanner" && <div className="solver-note">
        <p><Text id="ui.scannerHandoff" /></p>
        {scannerAvailable && <Link href="/detect" prefetch={false}><Text id="ui.openScanner" /></Link>}
      </div>}
      {draft.entry === "facelets" && <>
        <label><span><Text id="ui.facelets" /></span><textarea data-testid="state-string-input" rows={3} spellCheck={false}
          value={draft.facelets} onChange={event => onChange({ facelets: event.target.value, edited: true }, true)} /></label>
        <p className="small-note"><Text id="ui.faceletCount" /><code>N</code>{" "}<Text id="ui.faceletUnknown" /></p>
      </>}
      {method !== "cfop" && draft.entry !== "scanner" && <label className="basis-control"><Text id="ui.basis" /><select aria-label={localize("ui.basisAria")} value={draft.basis} onChange={event => {
          const basis = event.target.value === "spatial" ? "spatial" : "canonical";
          if (basis !== draft.basis && window.confirm(localize("copy.basisConfirm"))) {
            setPreview(null); onChange({ basis, edited: true }, true);
          }
        }}><option value="canonical"><Text id="ui.canonicalBasis" /></option><option value="spatial"><Text id="ui.spatialBasis" /></option></select>
      </label>}
    </fieldset>
    {error && <p role="alert" className="error-message" data-testid="scramble-error">{error}</p>}
  </section>;
}

export function cfopInputStatus(facelets: string) {
  if (!facelets.trim()) return "readiness.input" as const;
  if (facelets.includes("N")) return "readiness.unknown" as const;
  try {
    assertPhysicallySolvableCubeFaceletsV1(facelets);
    return "";
  } catch {
    return "readiness.invalid" as const;
  }
}
