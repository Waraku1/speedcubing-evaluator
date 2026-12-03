import { expect, test } from "@playwright/test";
import Cube from "cubejs";
import { applyMoves, SOLVED_STATE } from "../../src/lib/cube/moves";

const F2L = applyMoves(SOLVED_STATE, ["R", "U", "R'"]);
const T_PERM = applyMoves(SOLVED_STATE, [
  "R", "U", "R'", "U'", "R'", "F", "R2", "U'", "R'", "U'", "R", "U", "R'", "F'", "U",
]);

test("a substep result supports comparison and playback while preserving input", async ({ page }) => {
  await page.goto("/solver");
  const input = page.getByTestId("state-string-input");
  await input.fill(F2L);
  await page.getByRole("radio", { name: "F2L", exact: true }).check();
  await expect(page.getByRole("checkbox", { name: /Include Slice Moves/ })).toBeChecked();
  await page.getByRole("button", { name: /Search ·/ }).click();
  const results = page.getByTestId("substep-results");
  await expect(results.getByRole("status").first()).toContainText("Optimal");
  await expect(results.getByRole("button", { name: "再生・分析" })).toHaveCount(10);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await results.getByRole("button", { name: /をコピー/ }).first().click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe("R U' R'");
  await results.getByLabel("並べ替え").selectOption("fingerDemand");
  await results.getByRole("button", { name: "再生・分析" }).first().click();
  await expect(page.locator(".state-code")).toHaveText(F2L);
  await page.getByTestId("next-step-button").click();
  await expect(page.locator(".state-code")).not.toHaveText(F2L);
  await expect(input).toHaveValue(F2L);
  await page.getByText("AES Demand の詳細", { exact: true }).click();
  await expect(page.getByRole("region", { name: "候補の再生と AES 分析" }).getByRole("row", { name: /合計/ })).toBeVisible();
  await page.getByTestId("previous-step-button").click();
  await expect(page.locator(".state-code")).toHaveText(F2L);
});

test("Cancel stops a deep search and a new configuration accepts only its own results", async ({ page }) => {
  await page.goto("/solver");
  const input = page.getByTestId("state-string-input");
  await input.fill(T_PERM);
  await page.getByRole("radio", { name: "PLL", exact: true }).check();
  await page.getByLabel("探索の深さ").selectOption("deep");
  await page.getByRole("button", { name: /Search ·/ }).click();
  await page.getByRole("button", { name: /Cancel ·/ }).click();
  await expect(page.getByText("探索をキャンセルしました", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: /Search ·/ }).click();
  await input.fill(SOLVED_STATE);
  const results = page.getByTestId("substep-results");
  await expect(results).toHaveCount(0);
  await page.getByRole("button", { name: /Search ·/ }).click();
  await expect(results).toContainText("目標達成済み");
  await expect(results.getByRole("button", { name: "再生・分析" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Cancel ·/ })).toHaveCount(0);
});


test("slice PLL shows physical moves and identifies unavailable Demand", async ({ page }) => {
  const cube = new Cube().move("M2 U M2 U2 M2 U M2");
  const facelets = cube.move(cube.upright()).asString();
  await page.goto("/solver");
  await page.getByTestId("state-string-input").fill(facelets);
  await page.getByRole("radio", { name: "PLL", exact: true }).check();
  await page.getByRole("button", { name: /Search ·/ }).click();
  const results = page.getByTestId("substep-results");
  const row = results.getByRole("row", { name: /M2 U M2 U2 M2 U M2/ });
  await expect(row.getByText("未定義のスライス手")).toBeVisible();
  await row.getByRole("button", { name: "再生・分析" }).click();
  for (let index = 0; index < 7; index++) await page.getByTestId("next-step-button").click();
  const replayed = await page.locator(".state-code").textContent();
  const final = Cube.fromString(replayed!);
  expect(final.move(final.upright()).asString()).toBe(SOLVED_STATE);
  await page.getByText("AES Demand の詳細", { exact: true }).click();
  await expect(page.getByText("現在の AES Demand モデルには M2 の動作定義がありません。")).toBeVisible();
});
