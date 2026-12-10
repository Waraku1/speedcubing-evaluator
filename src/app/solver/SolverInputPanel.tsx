"use client";

import Link from "next/link";
import { useState } from "react";
import { CubeNet } from "@/components/cube/CubeNet";
import { CubeNetEditor } from "@/components/cube/CubeNetEditor";
import { assertPhysicallySolvableCubeFaceletsV1 } from "@/lib/cube/cubeFaceletValidationV1";
import { centerKey } from "@/lib/goal-search/physical";
import { validateCubeDraftV1, updateCubeDraftTokenV1, type CubeDraftTokenV1 } from "@/lib/ui/cubeDraftV1";
import { generateScramble, type SolverInput, type SolverMethod } from "@/lib/ui/solverInput";

export type InputMode = "scramble" | "editor" | "scanner" | "facelets";
export type InputDraft = SolverInput & { entry: InputMode; scramble: string; edited: boolean };
const modes = [
  ["scramble", "Scramble"], ["editor", "ステッカー編集"], ["scanner", "Scanner"], ["facelets", "Facelets"],
] as const;

export function SolverInputPanel({ method, draft, onChange, disabled }: {
  method: SolverMethod; draft: InputDraft; onChange: (change: Partial<InputDraft>, commit?: boolean) => void; disabled: boolean;
}) {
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
  const basisLabel = method === "cfop" ? "標準の URFDLB 配置" : draft.basis === "spatial"
    ? "指定した固定フレームで保持した配置" : "標準の URFDLB 配置";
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
    <div className="panel-heading"><h2 id="solver-input-title">キューブ入力</h2><p>入力基準 · {basisLabel}</p></div>
    <fieldset className="solver-inputs" disabled={disabled}>
      <legend className="sr-only">入力方法</legend>
      <div className="input-modes">{modes.map(([id, label]) => <label key={id}>
        <input type="radio" name="solver-input-mode" value={id} checked={draft.entry === id} onChange={() => {
          setError(""); setPreview(null); onChange({ entry: id });
        }} /><span>{label}</span>
      </label>)}</div>
      {draft.entry === "scramble" && <>
        <label><span lang="en">Scramble notation</span><textarea rows={2} spellCheck={false} autoCapitalize="off"
          placeholder="R U R' U2" value={draft.scramble} onChange={event => {
            setError(""); setPreview(null); onChange({ scramble: event.target.value, edited: true });
          }} aria-describedby="scramble-help" /></label>
        <p id="scramble-help" className="small-note">完成状態に記号を順番に適用します。外層、M/E/S、ワイド、x/y/z と、既存の小文字ワイド表記を使用できます。</p>
        <div className="search-controls">
          <button type="button" onClick={generate}>プレビュー</button>
          <button type="button" disabled={!currentPreview} onClick={() => {
            if (currentPreview) {
              onChange({ facelets: currentPreview.facelets, edited: true }, true);
              setPreview(null);
              setError("");
            }
          }}>Apply Scramble</button>
        </div>
        {currentPreview && <div className="scramble-preview" data-testid="scramble-preview">
          <p className="mono">{currentPreview.notation}</p>
          <CubeNet state={currentPreview.physical} label="スクランブル適用前のプレビュー" />
          <p>プレビューのセンター · <code>{currentPreview.centers}</code></p>
          {currentPreview.physical !== currentPreview.facelets && <p className="small-note">CFOP への適用時は、同じキューブを標準センターの配置に戻します。</p>}
        </div>}
      </>}
      {draft.entry === "editor" && (canEdit ? <>
        <CubeNetEditor draft={stickers} selectedToken={token} activeStickerIndex={activeSticker} disabled={disabled}
          onSelectToken={setToken} onActivateSticker={setActiveSticker} paletteName="solver-sticker-palette"
          onEditSticker={(index, color) => onChange({ facelets: updateCubeDraftTokenV1(stickers, index, color).join(""), edited: true }, true)} />
        <p role="status" lang="en">{validation?.message}</p>
      </> : <div className="solver-note">
        <p>この状態は固定センターのエディターでは編集できません。現在の入力を保持しています。</p>
        <p>Facelets で編集するか、Scramble で別の状態をプレビューしてください。</p>
      </div>)}
      {draft.entry === "scanner" && <div className="solver-note">
        <p>2 つの持ち方で撮影し、全ステッカーを確認します。Evaluate に戻ったらキューブを Solver に転送できます。</p>
        <Link href="/detect" prefetch={false}>Scanner を開く →</Link>
      </div>}
      {draft.entry === "facelets" && <>
        <label><span lang="en">URFDLB facelets</span><textarea data-testid="state-string-input" rows={3} spellCheck={false}
          value={draft.facelets} onChange={event => onChange({ facelets: event.target.value, edited: true }, true)} /></label>
        <p className="small-note">各面 9 文字、合計 54 文字。<code>N</code> は未確認のステッカーです。</p>
      </>}
      {method !== "cfop" && draft.entry !== "scanner" && <label className="basis-control">入力基準
        <select aria-label="Input coordinates" value={draft.basis} onChange={event => {
          const basis = event.target.value === "spatial" ? "spatial" : "canonical";
          if (basis !== draft.basis && window.confirm("現在の文字列を、選択した入力基準で読み直します。続けますか？")) {
            setPreview(null); onChange({ basis, edited: true }, true);
          }
        }}><option value="canonical">標準の URFDLB 配置</option><option value="spatial">指定フレームで保持した配置</option></select>
      </label>}
    </fieldset>
    {error && <p role="alert" className="error-message" data-testid="scramble-error">{error}</p>}
  </section>;
}

export function cfopInputStatus(facelets: string) {
  if (!facelets.trim()) return "キューブを入力してください。";
  if (facelets.includes("N")) return "未確認のステッカーをすべて確認してください。";
  try {
    assertPhysicallySolvableCubeFaceletsV1(facelets);
    return "";
  } catch {
    return "54 文字の色、固定センター、キューブの物理的な整合性を確認してください。";
  }
}
