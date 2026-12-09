import { openAdvanced } from "./helpers/solver-controls";
import { expect, test } from "@playwright/test";
import Cube from "cubejs";
import { isAlignedCrossSolved, isF2LSolved, isF2LSlotSolved, isOLLSolved } from "../../src/lib/cfop-solver/detection";
import { SOLVED_STATE } from "../../src/lib/cube/moves";
import type { CubeDraftTokenV1 } from "../../src/lib/ui/cubeDraftV1";
import {
  createScannerDraftHandoffV1,
  SCANNER_DRAFT_HANDOFF_STORAGE_KEY_V1,
  serializeScannerDraftHandoffV1,
} from "../../src/lib/ui/scannerDraftHandoffV1";

function upright(cube: Cube) {
  return cube.move(cube.upright()).asString();
}

test("production workbench, governed evaluation and Solver coexist", async ({ page }) => {
  test.setTimeout(90_000);
  const f2l = upright(new Cube().move("R U R'"));
  const oll = upright(new Cube().move("F R U R' U' F'"));
  const hPerm = "M2 U M2 U2 M2 U M2";
  const pll = upright(new Cube().move(hPerm));
  const draft = f2l.split("") as CubeDraftTokenV1[];
  const handoff = serializeScannerDraftHandoffV1(createScannerDraftHandoffV1(draft));
  await page.addInitScript(([key, value]) => {
    if (location.pathname === "/") sessionStorage.setItem(key, value);
  }, [SCANNER_DRAFT_HANDOFF_STORAGE_KEY_V1, handoff]);

  await page.goto("/");
  await expect(page.getByRole("region", { name: "Enter the cube state" })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Primary" });
  for (const [name, href] of [["Evaluate", "/"], ["Scanner", "/detect"], ["Solver", "/solver"], ["Saved", "/saved"], ["Procedures", "/logs"]]) {
    await expect(nav.getByRole("link", { name, exact: true })).toHaveAttribute("href", href);
  }
  await expect(page.getByText("Account", { exact: true })).toBeVisible();

  let evaluations = 0;
  page.on("request", request => {
    if (new URL(request.url()).pathname === "/api/evaluate") evaluations++;
  });
  const evaluation = page.waitForResponse(response => response.url().endsWith("/api/evaluate"));
  await page.getByRole("button", { name: "Run evaluation" }).click();
  const evaluated = await evaluation;
  expect(evaluated.ok()).toBe(true);
  const { result } = await evaluated.json();
  expect(result.domainDemand).toMatchObject({ schemaId: "SPEC-DM-001", architecture: "P-C" });
  expect(result.domainDemand).not.toHaveProperty("vectors");
  await expect(page.getByRole("heading", { name: "Evaluation result", level: 2 })).toBeVisible();

  await page.getByRole("link", { name: "Open cube in Solver" }).click();
  const input = page.getByTestId("state-string-input");
  await expect(input).toHaveValue(f2l);
  const cfop = page.waitForResponse(response => response.url().endsWith("/api/cfop"));
  await page.getByRole("button", { name: /Solve ·/ }).click();
  expect((await cfop).ok()).toBe(true);
  await expect(page.getByTestId("solve-result")).toContainText("完成を検証済み");
  const fullMoves = await page.getByTestId("moves-display").textContent();
  expect(upright(Cube.fromString(f2l).move(fullMoves!))).toBe(SOLVED_STATE);

  let workers = 0;
  page.on("worker", () => workers++);
  const search = page.getByRole("button", { name: /Search ·/ });
  const results = page.getByTestId("substep-results");
  for (const [stage, state] of [["F2L", f2l], ["OLL", oll], ["PLL", pll]]) {
    await input.fill(state);
    await page.getByRole("radio", { name: stage, exact: true }).check();
    await search.click();
    await expect(results.getByRole("heading", { name: "探索結果" })).toBeVisible();
    await expect(search).toBeEnabled({ timeout: 15_000 });
    const algorithm = await results.locator("tbody code").first().textContent();
    const replay = upright(Cube.fromString(state).move(algorithm!));
    if (stage === "F2L") {
      expect(isAlignedCrossSolved(replay).solved).toBe(true);
      expect(isF2LSlotSolved(replay, "FR")).toBe(true);
    } else if (stage === "OLL") {
      expect(isF2LSolved(replay).solved && isOLLSolved(replay)).toBe(true);
    } else {
      expect(replay).toBe(SOLVED_STATE);
    }
  }

  const row = results.getByRole("row").filter({ has: page.getByText(hPerm, { exact: true }) });
  await openAdvanced(page);
  const toggle = page.getByRole("checkbox", { name: /Experimental Slice Demand/ });
  await expect(toggle).not.toBeChecked();
  await expect(row.getByText("推定が不完全")).toBeVisible();
  const select = row.getByRole("button", { name: "再生・分析" });
  await select.click();
  const next = page.getByTestId("next-step-button");
  await next.click();
  await page.getByText("実行モデルと根拠", { exact: true }).click();
  await toggle.check();
  const playback = page.getByRole("region", { name: "選択した候補" });
  await expect(playback.getByRole("row", { name: /合計/ }).getByRole("cell")).toHaveText([
    "3.840", "1.400", "0.000", "0.700",
  ]);
  await expect(playback.getByText(/slice-demand-v1/)).toBeVisible();
  await expect(page.getByTestId("current-step")).toHaveText("1 / 7 · M2");
  await expect(select).toHaveAttribute("aria-pressed", "true");
  for (let index = 1; index < 7; index++) await next.click();
  expect(upright(Cube.fromString((await page.getByTestId("playback-facelets").textContent())!))).toBe(SOLVED_STATE);
  await toggle.uncheck();
  await expect(row.getByText("推定が不完全")).toBeVisible();
  expect(workers).toBe(3);
  expect(evaluations).toBe(1);

  await page.goto("/detect");
  await expect(page.locator("[data-scanner-state]")).toBeVisible();
  await page.goto("/saved");
  await expect(page.getByRole("heading", { name: "Sign in to view saved analyses" })).toBeVisible();
  await page.goto("/logs");
  await expect(page.getByRole("heading", { name: "Sign in to view saved procedures" })).toBeVisible();
  const providers = await page.request.get("/api/auth/providers");
  expect(providers.ok()).toBe(true);
  expect(await providers.json()).toHaveProperty("github");
  for (const endpoint of ["/api/saved-analyses", "/api/procedure-logs"]) {
    expect((await page.request.get(endpoint)).status()).toBe(401);
  }
});
