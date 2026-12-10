import { openFacelets, openAdvanced } from "./helpers/solver-controls";
import { expect, test } from "@playwright/test";
import Cube from "cubejs";

test("cancels and restarts exploration, then selects a longer trade-off and saves it", async ({ page }) => {
  const scramble = "R U R' U2 R U R'";
  const algorithm = "R U' R' U' R U2 R'";
  const facelets = new Cube().move(scramble).asString();
  await page.goto("/solver");
  await openFacelets(page);
  await page.getByTestId("state-string-input").fill(facelets);
  await page.getByRole("radio", { name: "F2L", exact: true }).check();
  await openAdvanced(page);
  const strategy = page.getByLabel("Search strategy");
  const depth = page.getByLabel("Search depth");
  const search = page.getByRole("button", { name: /^Search ·/ });
  const sliceModel = page.getByRole("checkbox", { name: /Experimental Slice Demand/ });
  const results = page.getByTestId("substep-results");
  await expect(strategy).toHaveValue("shortest");
  await strategy.selectOption("multi-objective");
  await expect(page.getByLabel("Extra-turn allowance")).toHaveValue("2");

  await depth.selectOption("deep");
  await expect(page.getByLabel("Extra-turn allowance")).toHaveValue("4");
  await search.click();
  await expect(page.getByTestId("state-string-input")).toBeDisabled();
  await expect(results.getByRole("button", { name: "Save algorithm" }).first()).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: /Cancel ·/ }).click();
  await expect(results.getByRole("status").first()).toContainText("探索を中止しました");
  await expect(results.getByRole("button", { name: "Save algorithm" }).first()).toBeVisible();
  await expect(strategy).toBeEnabled();

  await depth.selectOption("standard");
  await search.click();
  await expect(search).toBeEnabled({ timeout: 10_000 });
  await expect(results.getByText("Proven shortest", { exact: true }).locator("..")).toContainText("6");
  await expect(results.getByRole("status").first()).not.toContainText("キャンセル");
  console.log("Standard Search:", await results.getByRole("status").first().textContent());
  console.log("Retained:", await results.getByText(/探索時の保持/).textContent());

  await expect(results.getByText("Trade-off plot")).toBeVisible();
  await results.getByLabel("Reference estimate").selectOption("gripDemand");
  const dot = results.getByRole("button", { name: `${algorithm}, 7 turns, Grip 1.400, non-dominated in retained set`, exact: true });
  await dot.focus();
  await dot.press("Enter");
  await expect(dot).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("next-step-button").click();
  await expect(page.getByTestId("current-step")).toHaveText("1 / 7 · R");
  await expect(page.getByTestId("playback-facelets")).toHaveText(Cube.fromString(facelets).move("R").asString());

  await sliceModel.check();
  await expect(results.getByText(/保持候補の再分析/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Re-search/ })).toBeEnabled();
  await expect(page.getByTestId("current-step")).toHaveText("1 / 7 · R");
  await results.getByRole("checkbox", { name: "比較可能な候補は非支配のみ" }).check();
  await sliceModel.uncheck();
  const selected = results.getByRole("row").filter({ has: page.getByText(algorithm, { exact: true }) });
  await selected.getByRole("button", { name: "Save algorithm" }).click();
  await page.getByRole("link", { name: "Open in Library" }).click();
  await expect(page.locator("section[aria-labelledby=algorithm-title]").getByText(algorithm, { exact: true })).toBeVisible();
});
