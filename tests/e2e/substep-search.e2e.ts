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


test("slice PLL toggles experimental Demand without repeating search or playback", async ({ page }) => {
  const algorithm = "M2 U M2 U2 M2 U M2";
  const cube = new Cube().move(algorithm);
  const facelets = cube.move(cube.upright()).asString();
  let searches = 0;
  page.on("worker", () => searches++);

  await page.goto("/solver");
  const input = page.getByTestId("state-string-input");
  await input.fill(facelets);
  await page.getByRole("radio", { name: "PLL", exact: true }).check();
  const search = page.getByRole("button", { name: /Search ·/ });
  await search.click();
  const results = page.getByTestId("substep-results");
  const row = results.getByRole("row").filter({ has: page.getByText(algorithm, { exact: true }) });
  const toggle = results.getByRole("checkbox", { name: "Experimental Slice Demand" });
  await expect(toggle).not.toBeChecked();
  await expect(row.getByText("未定義のスライス手")).toBeVisible();
  await expect(search).toBeEnabled();
  const candidateCount = await results.getByRole("button", { name: "再生・分析" }).count();

  const select = row.getByRole("button", { name: "再生・分析" });
  await select.click();
  const next = page.getByTestId("next-step-button");
  await next.click();
  const stateCode = page.locator(".state-code");
  const playbackState = await stateCode.textContent();
  await page.getByText("AES Demand の詳細", { exact: true }).click();
  const details = page.getByRole("region", { name: "候補の再生と AES 分析" });
  await expect(details.getByText("現在の AES Demand モデルには M2 の動作定義がありません。")).toBeVisible();

  await toggle.check();
  for (const summary of ["実験的推定", "Finger 3.84", "Grip 1.40", "Orientation 0.00", "Continuity 0.70"]) {
    await expect(row.getByText(summary, { exact: true })).toBeVisible();
  }
  await expect(details.getByRole("rowheader")).toHaveText([
    ...algorithm.split(" ").map((move, index) => `${index + 1}. ${move}`), "合計",
  ]);
  await expect(details.getByRole("row", { name: /合計/ }).getByRole("cell")).toHaveText([
    "3.840", "1.400", "0.000", "0.700",
  ]);
  await results.getByLabel("並べ替え").selectOption("fingerDemand");
  const fingerLabels = await results.getByText(/^Finger \d/, { exact: false }).allTextContents();
  const fingerTotals = fingerLabels.map(label => Number(label.slice("Finger ".length)));
  expect(fingerTotals.length).toBeGreaterThan(1);
  expect(fingerTotals).toEqual([...fingerTotals].sort((a, b) => a - b));
  await expect(select).toHaveAttribute("aria-pressed", "true");
  await expect(stateCode).toHaveText(playbackState!);

  await toggle.uncheck();
  await expect(row.getByText("未定義のスライス手")).toBeVisible();
  await expect(details.getByText("現在の AES Demand モデルには M2 の動作定義がありません。")).toBeVisible();
  await expect(results.getByRole("button", { name: "再生・分析" })).toHaveCount(candidateCount);
  await expect(select).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("current-step")).toHaveText("1 / 7 · M2");
  await expect(input).toHaveValue(facelets);
  expect(searches).toBe(1);
  for (let index = 1; index < 7; index++) await next.click();
  const final = Cube.fromString((await stateCode.textContent())!);
  expect(final.move(final.upright()).asString()).toBe(SOLVED_STATE);
});
