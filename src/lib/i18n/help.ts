export const helpVersion = "product-help-v1";

export const helpSections = [
  { id: "quick-start", items: ["guide.quickStart.body"] },
  { id: "input", items: ["guide.input.basis", "guide.input.frame", "guide.input.unknown"] },
  { id: "search", items: ["guide.search.methods", "guide.search.prerequisites", "guide.search.depth", "guide.search.alphabet"] },
  { id: "complete", items: ["guide.complete.cases", "guide.complete.metrics", "guide.complete.segments"] },
  { id: "comparison", items: ["guide.comparison.proof", "guide.comparison.extra", "guide.comparison.pareto"] },
  { id: "playback", items: ["guide.playback.controls", "guide.playback.motion"] },
  { id: "library", items: ["guide.library.practice"] },
  { id: "scanner", items: ["guide.scanner.review"] },
  { id: "models", items: ["guide.models.evidence"] },
  { id: "storage", items: ["guide.storage.records", "guide.storage.backup"] },
  { id: "troubleshooting", items: ["guide.troubleshooting.actions"] },
] as const;

export type HelpTopic = (typeof helpSections)[number]["id"];

export const helpTitleKeys = {
  "quick-start": "guide.quickStart", input: "guide.input", search: "guide.search", complete: "guide.complete",
  comparison: "guide.comparison", playback: "guide.playback", library: "guide.library", scanner: "guide.scanner",
  models: "guide.models", storage: "guide.storage", troubleshooting: "guide.troubleshooting",
} as const;

export function helpForPath(path: string): readonly HelpTopic[] {
  if (path.startsWith("/solver")) return ["input", "search", "complete", "comparison", "playback"];
  if (path.startsWith("/detect")) return ["scanner", "input"];
  if (path.startsWith("/library")) return ["library", "playback", "storage"];
  if (path.startsWith("/saved") || path.startsWith("/logs")) return ["storage"];
  if (path.startsWith("/research")) return ["models", "comparison"];
  if (path.startsWith("/demo")) return ["quick-start", "playback"];
  return ["quick-start", "input", "storage"];
}
