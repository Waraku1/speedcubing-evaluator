/** Preserve the ranked primary, a contrasting history, then distinct techniques and carried states. */
export function retainTechniqueBeam<T>(ranked: readonly T[], alternate: T | undefined, width: number,
  latestTechnique: (path: T) => string | null, stateKey: (path: T) => string): T[] {
  const techniques = new Set<string | null>();
  const states = new Set<string>();
  const kept = new Set<T>();
  const keep = (path: T) => {
    techniques.add(latestTechnique(path));
    states.add(stateKey(path));
    kept.add(path);
  };
  keep(ranked[0]);
  if (alternate) keep(alternate);
  for (const path of ranked) {
    if (techniques.has(latestTechnique(path))) continue;
    keep(path);
    if (kept.size === width) return [...kept];
  }
  for (const path of ranked) {
    const key = stateKey(path);
    if (states.has(key)) continue;
    states.add(key);
    kept.add(path);
    if (kept.size === width) return [...kept];
  }
  return [...new Set([...kept, ...ranked])].slice(0, width);
}
