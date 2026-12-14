"use client";

import { Component, lazy, Suspense, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { CubeNet } from "@/components/cube/CubeNet";
import { useLocale } from "@/components/i18n/Locale";
import { isRotationMove, type CubeFace, type ExecutionMove } from "@/lib/cube/executionNotation";
import { absoluteColors, centerKey } from "@/lib/goal-search/physical";
import "./playback.css";

const SpatialCube = lazy(() => import("./SpatialCube"));
function subscribeMotion(update: () => void) {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}

const speeds = [0.25, 0.5, 1, 2];

class RendererBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

export function CubePreview({state,label}: {state:string; label:string}) {
  const supported = useSpatialSupport();
  const net = <CubeNet state={state} label={label} />;
  return supported ? <RendererBoundary fallback={net}><Suspense fallback={net}>
    <SpatialCube state={state} label={label} duration={0} position={0} />
  </Suspense></RendererBoundary> : net;
}

function useSpatialSupport() {
  return useSyncExternalStore(subscribeMotion,
    () => typeof CSS !== "undefined" && CSS.supports("transform-style", "preserve-3d"), () => true);
}

export type PlaybackTokenGroup = { label: string; start: number; end: number };

export function VerifiedPlayback({ moves, states, frame, position, seek, fixedFrame, segment, tokenGroups }: {
  moves: readonly ExecutionMove[]; states: readonly string[]; frame?: Record<CubeFace, CubeFace>;
  position: number; seek: (position: number) => void; fixedFrame?: boolean;
  segment?: { start: number; end: number; playing: boolean };
  tokenGroups?: readonly PlaybackTokenGroup[];
}) {
  const { t, language } = useLocale();
  const [spatial, setSpatial] = useState(true);
  const supported = useSpatialSupport();
  const reduced = useSyncExternalStore(subscribeMotion,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches, () => true);
  const [control, setControl] = useState<{ segment: typeof segment; playing: boolean }>();
  const [speed, setSpeed] = useState(1);
  const within = segment && position >= segment.start && position <= segment.end;
  const end = within ? segment.end : moves.length;
  const running = (control && control.segment === segment ? control.playing : segment?.playing) && position < end;
  const duration = (reduced ? 260 : 420) / speed;
  const state = states[position] ?? states[0];
  const colors = frame ? absoluteColors(state, frame) : state;
  const label = t("playback.state", { index: position, length: moves.length });
  const net = <CubeNet state={state} frame={frame} label={label} />;
  const fallback = <>{net}<p role="status">{t("playback.fallback")}</p></>;

  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => {
      if (position + 1 >= end) setControl({ segment, playing: false });
      seek(position + 1);
    }, duration);
    return () => window.clearTimeout(timer);
  }, [duration, end, position, running, seek, segment]);

  function jump(index: number) {
    setControl({ segment, playing: false });
    seek(index);
  }

  function toggle() {
    if (running) { setControl({ segment, playing: false }); return; }
    if (position >= end) seek(within ? segment.start : 0);
    setControl({ segment, playing: true });
  }

  // Group only a complete, contiguous partition of the verified action list.
  // Malformed presentation metadata must never hide actions or alter replay.
  const groups = tokenGroups?.filter(group => group.start < group.end);
  const validGroups = groups?.length && groups.every((group, index) =>
    Number.isInteger(group.start) && Number.isInteger(group.end) &&
    group.start === (index === 0 ? 0 : groups[index - 1].end) &&
    group.end <= moves.length) && groups[groups.length - 1].end === moves.length;
  function tokenButton(move: ExecutionMove, index: number, local = index) {
    return <button key={index} type="button" data-rotation={isRotationMove(move)} data-global={index+1} data-local={local+1} aria-current={index + 1 === position ? "step" : undefined}
      aria-label={`${index + 1} · ${move}`} onClick={() => jump(index + 1)}>{move}</button>;
  }

  return <div className="verified-playback">
    <div className="playback-toolbar" role="group" aria-label={t("playback.title")}>
      <button type="button" aria-pressed={!spatial} onClick={() => setSpatial(false)}>2D</button>
      <button type="button" aria-pressed={spatial} onClick={() => {
        setSpatial(true);
      }}>3D</button>
    </div>
    {spatial ? supported ? <RendererBoundary fallback={fallback}>
      <Suspense fallback={net}>
        <SpatialCube state={state} frame={frame} label={label}
          move={!reduced && running ? moves[position] : undefined} duration={duration} position={position} />
      </Suspense>
    </RendererBoundary> : fallback : net}
    <div className="playback-toolbar">
      <button type="button" onClick={() => jump(0)} disabled={!position}>{t("playback.first")}</button>
      <button type="button" onClick={() => jump(position - 1)} disabled={!position} data-testid="previous-step-button">{t("playback.prev")}</button>
      <button type="button" onClick={toggle} disabled={!moves.length}>{t(running ? "playback.pause" : "playback.play")}</button>
      <button type="button" onClick={() => jump(position + 1)} disabled={position >= moves.length} data-testid="next-step-button">{t("playback.next")}</button>
      <button type="button" onClick={() => jump(moves.length)} disabled={position >= moves.length}>{t("playback.last")}</button>
      <label>{t("playback.speed")} <select value={speed} onChange={event => setSpeed(Number(event.target.value))}>
        {speeds.map(rate => <option key={rate} value={rate}>{Intl.NumberFormat(language).format(rate)}×</option>)}
      </select></label>
    </div>
    <label className="playback-seek">{t("playback.seek")} <input type="range" min="0" max={moves.length}
      value={position} aria-valuetext={label} disabled={!moves.length} onChange={event => jump(Number(event.target.value))} /></label>
    <p data-testid="current-step" role="status">{position === 0 ? t("playback.initial") : `${position} / ${moves.length} · ${moves[position - 1]}`}</p>
    {fixedFrame && <p>{t("playback.centers")} · <code>{centerKey(colors)}</code></p>}
    <code className="verified-facelets" data-testid="playback-facelets">{colors}</code>
    <div className="playback-token-groups" role="group" aria-label={t("playback.tokens")}>
      {validGroups && groups ? groups.map(group => <section key={group.start}
        className="playback-token-group" data-playback-group={group.label} aria-label={group.label}>
        <div className="playback-token-heading">
          <strong>{group.label}</strong><span>{group.start + 1}–{group.end}</span>
        </div>
        <div className="playback-tokens">{moves.slice(group.start, group.end).map((move, offset) =>
          tokenButton(move, group.start + offset, offset))}</div>
      </section>) : <div className="playback-tokens">{moves.map((move,index) => tokenButton(move,index))}</div>}
    </div>
  </div>;
}
