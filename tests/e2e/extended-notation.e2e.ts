import { openFacelets, openAdvanced } from "./helpers/solver-controls";
import { expect, test } from "@playwright/test";
import Cube from "cubejs";
import { parseExecutionAlgorithm, toCubeJsMove } from "../../src/lib/cube/executionNotation";

test("searches an extended candidate, plays it, saves it and restores practice", async ({ page }) => {
  const input = new Cube().move("R U R'").asString();
  await page.goto("/solver");
  await openFacelets(page);
  await page.getByTestId("state-string-input").fill(input);
  await page.getByRole("radio", { name: "F2L", exact: true }).check();
  await openAdvanced(page);
  const wide = page.getByRole("checkbox", { name: "Include Wide Moves" });
  const rotations = page.getByRole("checkbox", { name: "Include Cube Rotations" });
  await expect(wide).not.toBeChecked();
  await expect(rotations).not.toBeChecked();
  await wide.check();
  await rotations.check();

  const start = page.getByRole("button", { name: /Search ·/ });
  await start.click();
  const results = page.getByTestId("substep-results");
  await expect(results.getByRole("status").first()).toContainText("最短 3 ターン");
  await expect(start).toBeEnabled({ timeout: 10_000 });
  console.log("Standard Search:", await results.getByRole("status").first().textContent());
  expect(await results.locator("tbody code").allTextContents()).toContain("Lw F' R'");

  const row = results.getByRole("row").filter({ has: page.locator("code").filter({ hasText: /\b[xyz](?:'|2)?(?=\s)/ }) });
  const algorithm = (await row.getByRole("rowheader").locator("code").textContent())!;
  await expect(row.getByText("推定が不完全")).toBeVisible();
  await row.getByRole("button", { name: "再生・分析" }).click();

  const moves = parseExecutionAlgorithm(algorithm);
  const cube = Cube.fromString(input);
  for (const [index, move] of moves.entries()) {
    await page.getByTestId("next-step-button").click();
    await expect(page.getByTestId("current-step")).toHaveText(`${index + 1} / ${moves.length} · ${move}`);
    await expect(page.getByTestId("playback-facelets")).toHaveText(cube.move(toCubeJsMove(move)).asString());
  }

  await row.getByRole("button", { name: "Save algorithm" }).click();
  await page.getByRole("link", { name: "Open in Library" }).click();
  const detail = page.locator("section[aria-labelledby=algorithm-title]");
  await expect(detail.getByText(algorithm, { exact: true })).toBeVisible();
  await expect(detail.getByText(/Complete numerical comparison is unavailable/)).toBeVisible();
  await detail.getByRole("button", { name: "Start practice" }).click();
  const practice = page.getByRole("region", { name: "Practice algorithm" });
  await expect(practice.getByRole("img", { name: "Required practice starting state" })).toBeVisible();
  await practice.getByRole("button", { name: "Practice untimed" }).click();
  await practice.getByRole("button", { name: "Record success" }).click();
  await expect(practice.getByText(/1 \/ 1 successful/)).toBeVisible();

  await page.reload();
  const library = page.getByRole("region", { name: /Saved algorithms/ });
  await expect(library.getByText(algorithm, { exact: true })).toBeVisible();
  await expect(library.getByText(/1 \/ 1 successful/)).toBeVisible();
});
