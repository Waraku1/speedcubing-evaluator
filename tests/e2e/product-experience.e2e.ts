import { expect, test, type Page } from "@playwright/test";
import Cube from "cubejs";

const screenshotDirectory = process.env.AES07_SCREENSHOTS;
const tradeoff = "R U' R' U' R U2 R'";

async function snapshot(page: Page, name: string) {
  if (screenshotDirectory) await page.screenshot({ path: `${screenshotDirectory}/${name}.png`, fullPage: true, animations: "disabled" });
}

async function assertWidth(page: Page) {
  expect(await page.evaluate(() => Math.max(document.body.scrollWidth, document.documentElement.scrollWidth))).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
}

test("walks through real examples, candidate reanalysis, practice and fixed-frame draft continuity", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Beyond the shortest solution." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in to save" })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Primary" });
  await expect(nav.getByRole("link", { name: "Evaluate", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.locator("#workbench-main")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.locator(".skip-link")).toBeFocused();
  await page.locator(".skip-link").blur();
  await assertWidth(page);
  await snapshot(page, "01-home-desktop");
  await page.getByRole("link", { name: "検証済みの例を試す" }).click();
  await expect(page.getByTestId("loaded-example")).toContainText("01 · Beyond shortest");
  await expect(nav.getByRole("link", { name: "Solver", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("substep-results")).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "Search strategy" })).toHaveValue("multi-objective");
  const search = page.getByRole("button", { name: /^Search ·/ });
  let workers = 0;
  page.on("worker", () => workers++);
  await search.click();
  await expect(search).toBeEnabled({ timeout: 10_000 });
  const results = page.getByTestId("substep-results");
  await expect(results.getByText("Proven shortest", { exact: true }).locator("..")).toContainText("6");
  await expect(results.getByText("Trade-off plot", { exact: true })).toBeVisible();
  await results.getByRole("combobox", { name: "Reference estimate" }).selectOption("gripDemand");
  const point = results.getByRole("button", { name: `${tradeoff}, 7 turns, Grip 1.400, non-dominated in retained set`, exact: true });
  await expect(point).toBeVisible();
  await snapshot(page, "02-solver-desktop");
  await point.focus();
  await point.press("Enter");
  const selected = page.getByRole("region", { name: "選択した候補" });
  await expect(selected).toBeFocused();
  await selected.getByTestId("next-step-button").click();
  await expect(selected.getByTestId("current-step")).toHaveText("1 / 7 · R");
  const before = workers;
  await page.getByText("Advanced settings", { exact: true }).click();
  await page.getByRole("combobox", { name: "Comparison model", exact: true }).selectOption("v2.1");
  await expect(page.getByTestId("retained-reanalysis")).toContainText("件比較可能");
  await expect(page.getByRole("button", { name: /^Re-search/ })).toBeEnabled();
  await expect(selected.getByTestId("current-step")).toHaveText("1 / 7 · R");
  await expect(selected.getByRole("region", { name: "Evidence-grounded v2.1 execution trace" })).toBeVisible();
  expect(workers).toBe(before);
  if (screenshotDirectory) await selected.screenshot({ path: `${screenshotDirectory}/03-candidate-desktop.png`, animations: "disabled" });
  for (const [width, height] of [[1280, 800], [768, 1024], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await assertWidth(page);
  }
  await expect(selected.getByRole("button", { name: "Save algorithm" })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  if (screenshotDirectory) {
    await page.screenshot({ path: `${screenshotDirectory}/04-solver-mobile.png`, animations: "disabled" });
    await results.locator(".candidate-list").first().screenshot({ path: `${screenshotDirectory}/06-mobile-candidates.png`, animations: "disabled" });
  }
  await selected.getByRole("button", { name: "Save algorithm" }).click();
  const practiceLink = await selected.getByRole("link", { name: "練習を始める" }).getAttribute("href");
  expect(practiceLink).toMatch(/^\/library#practice:/);
  await page.getByRole("link", { name: "Open in Library" }).click();
  await expect(page.getByRole("heading", { name: "Algorithm Library" })).toBeVisible();
  const detail = page.locator("section[aria-labelledby=algorithm-title]");
  await expect(detail.getByText(tradeoff, { exact: true })).toBeVisible();
  await assertWidth(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await snapshot(page, "05-library-desktop");
  await page.goto(practiceLink!);
  await expect(page.getByRole("region", { name: "Practice algorithm" })).toBeVisible();
  await page.getByRole("button", { name: "Practice untimed" }).click();
  await page.getByRole("button", { name: "Record success" }).click();
  await expect(page.getByText(/Success recorded/)).toBeVisible();

  await nav.getByRole("link", { name: "Solver", exact: true }).click();
  const chooser = page.getByRole("combobox", { name: "Verified examples" });
  await chooser.selectOption("roux-lse-v1");
  await page.getByRole("button", { name: "例を読み込む" }).click();
  const centers = page.getByTestId("physical-centers");
  await expect(centers).toHaveText("FRDBLU");
  await expect(page.getByTestId("substep-results")).toHaveCount(0);
  await page.getByRole("button", { name: "Search · LSE" }).click();
  await expect(page.getByTestId("method-proof")).toHaveText("Proven shortest · 3 turns");
  await results.getByRole("row").filter({ has: page.getByText("M2 U' M'", { exact: true }) }).getByRole("button", { name: "再生・分析" }).click();
  for (let index = 0; index < 3; index++) await selected.getByTestId("next-step-button").click();
  await expect(selected).toContainText("URFDLB");
  await page.getByText("Advanced settings", { exact: true }).click();
  await page.getByRole("combobox", { name: "Comparison model", exact: true }).selectOption("v2.1");
  await expect(page.getByTestId("retained-reanalysis")).toContainText("件比較可能");
  await expect(selected.getByTestId("current-step")).toHaveText("3 / 3 · M'");
  await page.getByRole("button", { name: /^Re-search/ }).click();
  await expect(page.getByRole("button", { name: "Search · LSE" })).toBeEnabled();
  await expect(page.getByTestId("retained-reanalysis")).toHaveCount(0);
  await expect(page.getByTestId("method-proof")).toHaveText("Proven shortest · 3 turns");

  await page.getByRole("radio", { name: "ステッカー編集", exact: true }).check();
  await expect(page.getByText(/固定センターのエディターでは編集できません/)).toBeVisible();
  await expect(centers).toHaveText("FRDBLU");
  await chooser.selectOption("zz-eocross-v1");
  await page.getByRole("button", { name: "例を読み込む" }).click();
  await expect(page.getByRole("combobox", { name: "Stage", exact: true })).toHaveValue("eocross");
  await expect(centers).toHaveText("URFDLB");
  await page.getByRole("radio", { name: "Scramble", exact: true }).check();
  const notation = page.getByRole("textbox", { name: "Scramble notation" });
  await notation.fill("F bad R");
  await page.getByRole("button", { name: "プレビュー", exact: true }).click();
  await expect(page.getByTestId("scramble-error")).toBeVisible();
  await expect(page.getByRole("button", { name: "Apply Scramble" })).toBeDisabled();
  await expect(centers).toHaveText("URFDLB");
  await notation.fill("M");
  await page.getByRole("button", { name: "プレビュー", exact: true }).click();
  await expect(page.getByTestId("scramble-preview")).toBeVisible();
  await expect(centers).toHaveText("URFDLB");
  await page.getByRole("button", { name: "Apply Scramble" }).click();
  await expect(page.getByTestId("goal-readiness")).toContainText(/センターが目標位置と一致していません/);
  await expect(page.getByRole("button", { name: "Search · EOCross" })).toBeDisabled();

  const method = page.getByRole("combobox", { name: "Method", exact: true });
  await method.selectOption("roux");
  await expect(centers).toHaveText("FRDBLU");
  await method.selectOption("zz");
  await expect(page.getByTestId("goal-readiness")).toContainText(/センターが目標位置と一致していません/);
  await chooser.selectOption("zz-eocross-v1");
  page.once("dialog", dialog => dialog.dismiss());
  await page.getByRole("button", { name: "例を読み込む" }).click();
  await expect(page.getByTestId("goal-readiness")).toContainText(/センターが目標位置と一致していません/);
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "例を読み込む" }).click();
  await page.getByRole("button", { name: "Search · EOCross" }).click();
  await expect(page.getByTestId("method-proof")).toHaveText("Proven shortest · 2 turns");

  await page.goto("/solver");
  await page.getByRole("radio", { name: "ステッカー編集", exact: true }).check();
  const first = page.locator('[data-sticker-index="0"]');
  await first.focus();
  await first.press("ArrowRight");
  const second = page.locator('[data-sticker-index="1"]');
  await expect(second).toBeFocused();
  await second.press("?");
  await expect(second).toHaveAttribute("data-token", "N");
  await expect(page.getByRole("button", { name: /^Solve ·/ })).toBeDisabled();
});

test("cancels active search, keeps verified candidates and ignores a worker after changing methods", async ({ page }) => {
  await page.goto("/solver?example=beyond-shortest-v1");
  await expect(page.getByTestId("loaded-example")).toBeVisible();
  await page.getByText("Advanced settings", { exact: true }).click();
  await page.getByRole("combobox", { name: "Search depth" }).selectOption("deep");
  const start = page.getByRole("button", { name: /^Search ·/ });
  await start.click();
  const results = page.getByTestId("substep-results");
  await expect(results.getByRole("button", { name: "Save algorithm" }).first()).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: /Cancel ·/ }).click();
  await expect(results.getByRole("status").first()).toContainText("探索を中止");
  await expect(results.getByRole("button", { name: "Save algorithm" }).first()).toBeVisible();

  await start.click();
  await expect(start).toBeDisabled();
  const method = page.getByRole("combobox", { name: "Method", exact: true });
  await method.selectOption("roux");
  await expect(page.getByRole("heading", { name: "Roux Solver" })).toBeVisible();
  await expect(results).toHaveCount(0);
  await method.selectOption("cfop");
  await page.getByRole("radio", { name: "Facelets", exact: true }).check();
  await expect(page.getByTestId("state-string-input")).toHaveValue(new Cube().move("R U R' U2 R U R'").asString());
  await expect(results).toHaveCount(0);
});
