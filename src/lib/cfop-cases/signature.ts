import { applyMoves, type Move } from "../cube/moves";
import { getOLLKey, getPLLKey } from "../cfop-solver/detection";

const aufs = ["U", "U2", "U'"] as const satisfies readonly Move[];
const sideColors = "RFLB";

function orientations(state: string) {
  return [state, ...aufs.map(move => applyMoves(state, [move]))];
}

export function ollSignature(state: string) {
  return orientations(state).map(getOLLKey).sort()[0];
}

export function pllSignature(state: string) {
  const keys = orientations(state).flatMap(position => {
    const key = getPLLKey(position);
    return [0, 1, 2, 3].map(shift => Array.from(key, color => sideColors[(sideColors.indexOf(color) + shift) % 4]).join(""));
  });
  return keys.sort()[0];
}
