"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import {
  CUBE_DRAFT_FACES_V1,
  CUBE_DRAFT_TOKENS_V1,
  faceForStickerIndexV1,
  isEditableStickerIndexV1,
  type CubeDraftFaceV1,
  type CubeDraftTokenV1,
  type CubeDraftV1,
} from "../../lib/ui/cubeDraftV1";
import { useLocale } from "@/components/i18n/Locale";
import type { Translate } from "@/lib/i18n/messages";
import { adjacentFaceCenters, stickerColors } from "@/lib/ui/spatialPlayback";
import styles from "./cube.module.css";

type CubeNetEditorProps = Readonly<{
  draft: CubeDraftV1;
  selectedToken: CubeDraftTokenV1;
  activeStickerIndex: number;
  disabled: boolean;
  onSelectToken(token: CubeDraftTokenV1): void;
  onActivateSticker(index: number): void;
  onEditSticker(index: number, token: CubeDraftTokenV1): void;
  canonicalNet?: boolean;
  reviewMode?: boolean;
  paletteName?: string;
}>;

function stickerLabel(
  t: Translate,
  face: CubeDraftFaceV1,
  indexWithinFace: number,
  token: CubeDraftTokenV1,
  editable: boolean,
  includeColorName: boolean
): string {
  const row = Math.floor(indexWithinFace / 3) + 1;
  const column = (indexWithinFace % 3) + 1;
  const colorName = token === "N" ? t("common.unknown") : t(`color.${token}`);
  const status = t(token === "N" ? "common.unknown" : "editor.known");
  return t("editor.sticker", {face, row, column, token: includeColorName ? `${token} (${colorName})` : token,
    status, editable: t(editable ? "editor.editable" : "editor.fixed")});
}

export function CubeNetEditor({
  draft,
  selectedToken,
  activeStickerIndex,
  disabled,
  onSelectToken,
  onActivateSticker,
  onEditSticker,
  canonicalNet = true,
  reviewMode = false,
  paletteName = "sticker-palette",
}: CubeNetEditorProps) {
  const { t } = useLocale();
  const [net, setNet] = useState(canonicalNet);
  useEffect(() => {
    const pending = requestAnimationFrame(() => {
      try {
        const saved = localStorage.getItem("aes-editor-view-v1");
        if (saved === "face" || saved === "net") setNet(saved === "net");
      } catch { /* browser storage is optional */ }
    });
    return () => cancelAnimationFrame(pending);
  }, []);
  function chooseView(next: boolean) {
    setNet(next);
    try { localStorage.setItem("aes-editor-view-v1", next ? "net" : "face"); } catch { /* current view remains usable */ }
  }
  const stickerRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const activeFace = faceForStickerIndexV1(activeStickerIndex);

  function focusSticker(index: number): void {
    if (!isEditableStickerIndexV1(index)) {
      return;
    }
    onActivateSticker(index);
    window.setTimeout(() => stickerRefs.current[index]?.focus(), 0);
  }

  function moveWithinFace(
    currentIndex: number,
    rowDelta: number,
    columnDelta: number
  ): void {
    const faceStart = Math.floor(currentIndex / 9) * 9;
    let row = Math.floor((currentIndex - faceStart) / 3);
    let column = (currentIndex - faceStart) % 3;

    for (let step = 0; step < 3; step += 1) {
      row += rowDelta;
      column += columnDelta;
      if (row < 0 || row > 2 || column < 0 || column > 2) {
        return;
      }
      const nextIndex = faceStart + row * 3 + column;
      if (isEditableStickerIndexV1(nextIndex)) {
        focusSticker(nextIndex);
        return;
      }
    }
  }

  function handleStickerKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number
  ): void {
    const key = event.key.toUpperCase();
    const shortcut = key === "?" ? "N" : key;

    if (CUBE_DRAFT_TOKENS_V1.includes(shortcut as CubeDraftTokenV1)) {
      event.preventDefault();
      onEditSticker(index, shortcut as CubeDraftTokenV1);
      return;
    }

    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onEditSticker(index, selectedToken);
      return;
    }

    const withinFace = index % 9;
    const row = Math.floor(withinFace / 3);
    const faceIndex = Math.floor(index / 9);

    switch (event.key) {
      case "ArrowUp":
        event.preventDefault();
        moveWithinFace(index, -1, 0);
        break;
      case "ArrowDown":
        event.preventDefault();
        moveWithinFace(index, 1, 0);
        break;
      case "ArrowLeft":
        event.preventDefault();
        moveWithinFace(index, 0, -1);
        break;
      case "ArrowRight":
        event.preventDefault();
        moveWithinFace(index, 0, 1);
        break;
      case "Home": {
        event.preventDefault();
        const rowStart = faceIndex * 9 + row * 3;
        focusSticker(rowStart);
        break;
      }
      case "End": {
        event.preventDefault();
        const rowEnd = faceIndex * 9 + row * 3 + 2;
        focusSticker(rowEnd);
        break;
      }
      case "PageUp":
      case "PageDown": {
        event.preventDefault();
        const direction = event.key === "PageUp" ? -1 : 1;
        const nextFace =
          (faceIndex + direction + CUBE_DRAFT_FACES_V1.length) %
          CUBE_DRAFT_FACES_V1.length;
        focusSticker(nextFace * 9 + withinFace);
        break;
      }
    }
  }

  return (
    <div className={styles.editor} data-edit-layout={net ? "net" : "face"}>
      <fieldset className={styles.palette} disabled={disabled}>
        <legend>{t("editor.palette")}</legend>
        <div className={styles.paletteOptions}>
          {CUBE_DRAFT_TOKENS_V1.map((token) => {
            const name = token === "N" ? t("common.unknown") : t(`color.${token}`);
            return (
              <label className={styles.paletteOption} key={token}>
                <input
                  checked={selectedToken === token}
                  aria-label={token === "N" ? name : token + " " + name}
                  name={paletteName}
                  onChange={() => onSelectToken(token)}
                  type="radio"
                  value={token}
                />
                <span className={styles.paletteVisual} data-token={token}>
                  <span className={styles.paletteSwatch} aria-hidden="true" />
                  <span>
                    <strong>{token === "N" ? "?" : token}</strong>
                    <small>{name}</small>
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div
        aria-label={t("editor.faces")}
        className={styles.faceTabs}
        role="group"
      >
        {CUBE_DRAFT_FACES_V1.map((face, faceIndex) => (
          <button
            aria-pressed={activeFace === face}
            className={styles.faceTab}
            disabled={disabled}
            key={face}
            onClick={() => focusSticker(faceIndex * 9)}
            type="button"
          >
            {face} <span>{t(`color.${face}`)}</span>
            <span className={styles.facePreview} aria-hidden="true">
              {draft.slice(faceIndex * 9, faceIndex * 9 + 9).map((token, i) => <i key={i} data-token={token} />)}
            </span>
          </button>
        ))}
      </div>

      <div className={styles.viewToggle} role="group" aria-label={t("product.editorView")}>
        <button type="button" aria-pressed={net} onClick={() => chooseView(true)}>Net</button>
        <button type="button" aria-pressed={!net} onClick={() => chooseView(false)}>Face</button>
      </div>
      <div
        className={`${styles.cubeNet} ${net ? styles.canonicalNet : ""}`}
        data-testid="cube-net-editor"
      >
        {CUBE_DRAFT_FACES_V1.map((face, faceIndex) => (
          <section
            aria-label={t("editor.face", {face, color: t(`color.${face}`)})}
            className={styles.face}
            data-active={activeFace === face}
            data-face={face}
            key={face}
          >
            <h3>
              <span>{face}</span> {t(`color.${face}`)}
            </h3>
            <div className={!net ? styles.faceSurround : undefined}>
              {!net && activeFace === face && Object.entries(adjacentFaceCenters(face)).map(([edge,neighbor]) => {
                const label = `${t(`product.edge.${edge as "top" | "right" | "bottom" | "left"}`)} · ${t(`color.${neighbor}`)} (${neighbor})`;
                return <span key={edge} className={styles.neighborCenter} data-neighbor={edge} data-face={neighbor}
                  role="img" aria-label={label} title={label}><i aria-hidden="true" style={{background:stickerColors[neighbor]}} />{neighbor}</span>;
              })}
              <div className={styles.faceGrid}>
              {Array.from({ length: 9 }, (_, withinFace) => {
                const index = faceIndex * 9 + withinFace;
                const token = draft[index];
                const editable = isEditableStickerIndexV1(index);
                const label = stickerLabel(
                  t, face,
                  withinFace,
                  token,
                  editable,
                  reviewMode
                );

                if (!editable && !reviewMode) {
                  return (
                    <div
                      aria-label={label}
                      className={styles.sticker}
                      data-sticker-fixed="true"
                      data-token={token}
                      key={index}
                      role="img"
                    >
                      <span aria-hidden="true">{token}</span>
                    </div>
                  );
                }

                if (!editable) {
                  return (
                    <button
                      aria-disabled="true"
                      aria-label={label}
                      className={styles.sticker}
                      data-sticker-fixed="true"
                      data-token={token}
                      key={index}
                      type="button"
                    >
                      <span aria-hidden="true">{token}</span>
                    </button>
                  );
                }

                return (
                  <button
                    aria-label={label}
                    className={styles.sticker}
                    data-sticker-editable="true"
                    data-sticker-index={index}
                    data-token={token}
                    disabled={disabled}
                    key={index}
                    onClick={() => onEditSticker(index, selectedToken)}
                    onFocus={() => onActivateSticker(index)}
                    onKeyDown={(event) => handleStickerKeyDown(event, index)}
                    ref={(element) => {
                      stickerRefs.current[index] = element;
                    }}
                    type="button"
                  >
                    <span aria-hidden="true">{token === "N" ? "?" : token}</span>
                  </button>
                );
              })}
              </div>
            </div>
          </section>
        ))}
      </div>
      <p className={styles.keyboardHelp}>
        {t("editor.keyboard")}
      </p>
    </div>
  );
}
