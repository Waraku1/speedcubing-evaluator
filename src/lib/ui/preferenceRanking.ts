import type { ComparisonPoint } from "../cfop-solver/substep-pareto";

export function preferenceScores<T>(
  rows: readonly T[], pointFor: (row: T) => ComparisonPoint | null, weights: readonly number[],
) {
  const total = weights.reduce((sum, value) => sum + value, 0);
  if (weights.length !== 5 || !Number.isFinite(total) || total <= 0 ||
      weights.some(value => !Number.isFinite(value) || value < 0)) return null;

  const normalizedWeights = weights.map(value => value / total);
  const complete = rows.flatMap(row => {
    const point = pointFor(row);
    return point && point.objectives.length === weights.length && point.objectives.every(Number.isFinite) ? [{row, point}] : [];
  });
  const identity = complete[0]?.point.identity;
  const compatible = complete.filter(({point}) => point.identity === identity);
  const minimum = weights.map((_, index) => Math.min(...compatible.map(({point}) => point.objectives[index])));
  const maximum = weights.map((_, index) => Math.max(...compatible.map(({point}) => point.objectives[index])));
  const scores = new Map(compatible.map(({row,point}) => [row, normalizedWeights.reduce((sum,weight,index) => {
    const span = maximum[index] - minimum[index];
    return sum + (span === 0 ? 0 : weight * (point.objectives[index] - minimum[index]) / span);
  }, 0)]));
  return {scores, identity, weights: normalizedWeights, minimum: compatible.length ? minimum : [], maximum: compatible.length ? maximum : []};
}

export function compareKnown(a: number | null, b: number | null, descending: boolean) {
  if (a === null) return b === null ? 0 : 1;
  if (b === null) return -1;
  return descending ? b - a : a - b;
}
