import { CUBE_FACES, type CubeFace } from "@/lib/cfop-solver/substep-types";
import "./cube-net.css";

export const COLORS: Record<string, string> = { U: "#ffffff", R: "#c83e3e", F: "#2f855a", D: "#f2c94c", L: "#dd7a16", B: "#2b6cb0" };

export function CubeNet({ state, frame, label = "現在のキューブ状態" }: {
  state: string; frame?: Record<CubeFace, CubeFace>; label?: string;
}) {
  return <div className="cube-net" role="img" aria-label={label} data-testid="cube-face-editor">
    {CUBE_FACES.map((face, index) => <div className={`cube-face face-${face}`} key={face}>
      <span>{face}</span><div className="face-grid">{state.slice(index * 9, index * 9 + 9).split("").map((color, i) =>
        <i key={i} style={{ background: COLORS[frame?.[color as CubeFace] ?? color] ?? "#334155" }} aria-label={`${face}${i + 1}: ${color}`} />)}</div>
    </div>)}
  </div>;
}
