"use client";

import { useId, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { useLocale } from "@/components/i18n/Locale";
import type { CubeFace, ExecutionMove } from "@/lib/cube/executionNotation";
import { coloredStickers, spatialTurn, stickerColors } from "@/lib/ui/spatialPlayback";

const neutral = { pitch: -25, yaw: -34 };
const faceRotation = { U: "rotateX(90deg)", D: "rotateX(-90deg)", F: "", B: "rotateY(180deg)", R: "rotateY(90deg)", L: "rotateY(-90deg)" };
const cssAxes = ["rotateX", "rotateY", "rotateZ"];

export default function SpatialCube({ state, frame, move, duration, label, position }: {
  state: string; frame?: Record<CubeFace, CubeFace>; move?: ExecutionMove; duration: number; label: string; position: number;
}) {
  const { t } = useLocale();
  const instructions = useId();
  const [camera, setCamera] = useState(neutral);
  const drag = useRef<{x: number; y: number; id: number} | null>(null);
  const turn = move && spatialTurn(move);
  function rotate(dx: number, dy: number) {
    setCamera(current => ({ yaw: (current.yaw + dx) % 360, pitch: Math.max(-85, Math.min(85, current.pitch + dy)) }));
  }
  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const active = drag.current;
    if (!active || active.id !== event.pointerId) return;
    rotate((event.clientX - active.x) * 0.6, -(event.clientY - active.y) * 0.6);
    drag.current = { x: event.clientX, y: event.clientY, id: active.id };
  }
  const stickers = coloredStickers(state, frame).map(({point: [x,y,z], normal: [nx,ny,nz], token, face}, index) => {
    const offset = [x + nx * 0.49, -y - ny * 0.49, z + nz * 0.49].map(value => `calc(${value} * var(--sticker-size))`).join(", ");
    return <i key={index} data-index={index} data-color={token} style={{
      backgroundColor: stickerColors[token] ?? "#334155",
      transform: `translate3d(${offset}) ${faceRotation[face]}`,
    }} />;
  });
  return <div className="spatial-view">
    <div className="spatial-viewport" role="group" aria-label={label} aria-describedby={instructions} tabIndex={0}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = {x: event.clientX, y: event.clientY, id: event.pointerId};
      }} onPointerMove={pointerMove} onLostPointerCapture={() => { drag.current = null; }}
      onKeyDown={event => {
        const vector = { ArrowLeft: [-12,0], ArrowRight: [12,0], ArrowUp: [0,12], ArrowDown: [0,-12] }[event.key];
        if (vector) { event.preventDefault(); rotate(vector[0], vector[1]); }
      }}>
      <div className="spatial-cube" aria-hidden="true" data-testid="spatial-cube" style={{
        transform: `rotateX(${camera.pitch}deg) rotateY(${camera.yaw}deg)`,
      }}>
        {turn ? <>
          {stickers.filter((_, index) => !turn.moving[index])}
          <div key={`${position}/${duration}`} className="spatial-layer" style={{
            "--turn-transform": `${cssAxes[turn.axis]}(${turn.degrees}deg)`, "--turn-duration": `${duration}ms`,
          } as CSSProperties}>{stickers.filter((_, index) => turn.moving[index])}</div>
        </> : stickers}
      </div>
    </div>
    <div className="playback-toolbar"><small id={instructions}>{t("playback.orbit")}</small>
      <button type="button" onClick={() => rotate(-90,0)} aria-label={t("execution.left")}>↶</button>
      <button type="button" onClick={() => rotate(90,0)} aria-label={t("execution.right")}>↷</button>
      <button type="button" onClick={() => setCamera(neutral)}>{t("playback.camera")}</button></div>
  </div>;
}
