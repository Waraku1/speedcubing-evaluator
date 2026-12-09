export type Pattern = {
  distance: Uint8Array;
  next: (value: number, move: number) => number;
  start: number;
};

export type SearchControl = { pause: () => boolean; progress: () => void };

export function checkpoints(control: SearchControl) {
  let lastYield = performance.now();
  return function* check() {
    if (performance.now() - lastYield >= 10) {
      control.progress();
      yield;
      lastYield = performance.now();
    }
    return control.pause();
  };
}

type Traversal = {
  patterns: readonly Pattern[];
  naturalOrder: readonly number[];
  alternateOrder: readonly number[];
  family: readonly number[];
  axis: readonly number[];
  limit: number;
  exploration: boolean;
  ceiling: () => number;
  goal: (path: readonly number[]) => "continue" | "terminal" | "found";
  control: SearchControl;
};

// Bounded IDA* traversal shared by normalized CFOP and fixed-frame goals.
export function* visitDepth({ patterns, naturalOrder, alternateOrder, family, axis, limit, exploration, ceiling,
  goal, control }: Traversal): Generator<void, "exhausted" | "found" | "paused"> {
  const path: number[] = [];
  const cursor = new Uint8Array(limit + 1);
  const entered = new Uint8Array(limit + 1);
  const axes = new Int8Array(limit + 1).fill(-1);
  const families = new Uint32Array(limit + 1);
  const levels = [patterns.map(pattern => pattern.start),
    ...Array.from({ length: limit }, () => new Array<number>(patterns.length))];
  const check = checkpoints(control);
  let iterations = 0;
  let depth = 0;
  while (depth >= 0) {
    if ((++iterations & 255) === 0 && (yield* check())) return "paused";
    const coords = levels[depth];
    const remaining = (exploration ? Math.min(limit, ceiling()) : limit) - depth;
    if (!entered[depth] && remaining >= 0) {
      entered[depth] = 1;
      if (patterns.every((pattern, index) => pattern.distance[coords[index]] === 0)) {
        const accepted = goal(path);
        if (accepted === "found") return "found";
        if (accepted === "terminal") cursor[depth] = naturalOrder.length;
      }
    }
    if (remaining > 0 && cursor[depth] < naturalOrder.length) {
      const order = exploration && depth % 2 === 0 ? alternateOrder : naturalOrder;
      const move = order[cursor[depth]++];
      const group = family[move];
      const moveAxis = axis[group];
      const used = moveAxis === axes[depth] ? families[depth] : 0;
      if (used & (1 << group)) continue;
      const next = levels[depth + 1];
      let index = 0;
      for (; index < patterns.length; index++) {
        const pattern = patterns[index];
        next[index] = pattern.next(coords[index], move);
        if (pattern.distance[next[index]] >= remaining) break;
      }
      if (index < patterns.length) continue;
      path.push(move);
      depth++;
      axes[depth] = moveAxis;
      families[depth] = used | (1 << group);
      cursor[depth] = 0;
      entered[depth] = 0;
      continue;
    }
    depth--;
    path.pop();
  }
  return "exhausted";
}
