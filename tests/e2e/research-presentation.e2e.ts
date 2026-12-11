import { expect, test, type Page } from "@playwright/test";
import summary from "../../src/lib/research/benchmark-summary.json";
import { benchmarkLinks } from "../../src/lib/research/evidence-links";
import { exampleId, SOLVER_EXAMPLES } from "../../src/lib/ui/solverExamples";

async function fitsViewport(page: Page) {
  const pageWidth = await page.evaluate(() => Math.max(document.body.scrollWidth, document.documentElement.scrollWidth));
  expect(pageWidth).toBeLessThanOrEqual(page.viewportSize()!.width);
}

test("opens the frozen evidence and walks through the live Solver and Library demo", async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Beyond the shortest solution." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Evaluate", exact: true })).toBeVisible();
  const primary = page.getByRole("navigation", { name: "Primary" });
  for (const name of ["Evaluate", "Solver", "Scanner", "Library", "Saved", "Procedures", "Research", "Demo"]) {
    await expect(primary.getByRole("link", { name, exact: true })).toBeVisible();
  }
  await page.getByRole("link", { name: "研究と検証結果 →" }).click();
  await expect(page.getByRole("heading", { name: "最短手順の先を探す" })).toBeVisible();
  await expect(primary.getByRole("link", { name: "Research", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "正規の DomainDemandV1" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ruwix · Finger Tricks" })).toHaveAttribute("href", "https://ruwix.com/the-rubiks-cube/fingertricks/");
  await fitsViewport(page);
  await page.screenshot({ path: testInfo.outputPath("research-desktop.png"), animations: "disabled" });
  await page.setViewportSize({ width: 390, height: 844 });
  await fitsViewport(page);
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.getByRole("link", { name: "ベンチマークを見る" }).click();
  await expect(page).toHaveURL(/\/research\/benchmarks$/);
  await expect(page.getByRole("link", { name: "測定プロトコル" })).toHaveAttribute("href", benchmarkLinks.protocol);
  await expect(page.getByRole("link", { name: "記録された結果" })).toHaveAttribute("href", benchmarkLinks.results);
  await expect(page.getByText("900 / 900 件")).toBeVisible();
  await expect(page.getByText("4 / 4 件", { exact: true })).toBeVisible();
  const search = page.getByRole("table", { name: "全ケースの結果と実測時間（ms）" });
  await expect(search.getByRole("row", { name: /^Standard/ })).toContainText("274 / 288 (95.1%)");
  await expect(search.getByRole("row", { name: /^Deep/ })).toContainText("35 / 288 (12.2%)");
  const stages = page.getByRole("table", { name: "段階別の実測値（Standard / Deep）" });
  await expect(stages.getByRole("row")).toHaveCount(13);
  await expect(stages.getByRole("row", { name: /Roux · CMLL/ })).toContainText("19 / 24");
  await expect(page.getByText("Roux · CMLL 5 件、ZZ · PLL 5 件", { exact: false })).toBeVisible();
  const verification = page.locator("#verification");
  await expect(verification.getByText("6,258", { exact: true })).toBeVisible();
  await expect(verification.getByText("11", { exact: true })).toBeVisible();
  const browser = page.getByRole("table", { name: "四つの例の自動操作で観測した経過時間（ms）" });
  await expect(browser.getByRole("row")).toHaveCount(5);
  await expect(browser.getByRole("row", { name: /human-execution/ })).toContainText("2,520.7");
  await page.screenshot({ path: testInfo.outputPath("benchmarks-desktop.png"), animations: "disabled" });

  await page.setViewportSize({ width: 390, height: 844 });
  await fitsViewport(page);
  await page.getByText("測定対象と凍結データの識別子").click();
  for (const hash of Object.values(summary.identity)) {
    await expect(page.getByText(hash, { exact: true })).toBeVisible();
  }
  await page.reload();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "本文へ移動" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#research-main")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "研究概要" })).toBeFocused();
  const stageTable = page.getByRole("region", { name: "段階別の実測値（Standard / Deep）" });
  await stageTable.scrollIntoViewIfNeeded();
  await stageTable.focus();
  await expect(stageTable).toBeFocused();
  expect(await stageTable.evaluate(element => getComputedStyle(element).outlineStyle)).toBe("solid");
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => stageTable.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
  await page.goto("/research/benchmarks#coverage");
  const coverage = page.getByRole("heading", { name: "実行モデルの網羅率" });
  await expect(coverage).toBeVisible();
  await coverage.evaluate(element => element.scrollIntoView({ block: "start" }));
  await page.screenshot({ path: testInfo.outputPath("benchmarks-mobile.png"), animations: "disabled" });

  await primary.getByRole("link", { name: "Demo", exact: true }).click();
  await expect(page.getByRole("heading", { name: /候補を探し、\s*比べて、再生する/ })).toBeVisible();
  await fitsViewport(page);
  const examples = page.locator("#examples");
  await expect(examples.getByRole("link")).toHaveCount(SOLVER_EXAMPLES.length);
  for (const example of SOLVER_EXAMPLES) {
    await expect(examples.locator(`a[href="/solver?example=${exampleId(example)}"]`)).toBeVisible();
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: testInfo.outputPath("demo-desktop.png"), animations: "disabled" });

  for (const example of SOLVER_EXAMPLES.slice(1)) {
    await examples.locator(`a[href="/solver?example=${exampleId(example)}"]`).click();
    await expect(page.getByTestId("loaded-example")).toContainText(example.label);
    await expect(page.getByTestId("substep-results")).toHaveCount(0);
    if (example.id === "human-execution") {
      const searchButton = page.getByRole("button", { name: /^Search ·/ });
      await searchButton.click();
      await expect(searchButton).toBeEnabled({ timeout: 12_000 });
      const wristCandidate = page.getByRole("table", { name: "保持候補" }).getByRole("row").filter({
        has: page.getByRole("rowheader", { name: /(?:^| )[RL](?:2|')?(?: |$)/ }),
      }).first();
      await wristCandidate.getByRole("button", { name: "再生・分析" }).click();
      const trace = page.getByRole("region", { name: "Evidence-grounded v2.1 execution trace" });
      await expect(trace).toBeVisible();
      await trace.getByText(/Instructional sources/).click();
      await expect(trace.getByRole("link").first()).toBeVisible();
    }
    await primary.getByRole("link", { name: "Demo", exact: true }).click();
  }

  await examples.getByRole("link", { name: /Beyond shortest/ }).click();
  await expect(page.getByTestId("loaded-example")).toContainText("Beyond shortest");
  const searchButton = page.getByRole("button", { name: /^Search ·/ });
  await searchButton.click();
  await expect(searchButton).toBeEnabled({ timeout: 12_000 });
  const results = page.getByTestId("substep-results");
  await expect(results.getByText("Proven shortest", { exact: true }).locator("..")).toContainText("6");
  const alternative = results.getByRole("row").filter({ has: page.getByText("R U' R' U' R U2 R'", { exact: true }) });
  const anotherCandidate = results.getByRole("row").filter({ has: page.getByRole("button", { name: "再生・分析" }) }).nth(1);
  const candidate = await alternative.count() ? alternative : anotherCandidate;
  const algorithm = await candidate.getByRole("rowheader").locator("code").innerText();
  const select = candidate.getByRole("button", { name: "再生・分析" });
  await select.focus();
  await select.press("Enter");
  const selected = page.getByRole("region", { name: "選択した候補" });
  await expect(selected).toBeFocused();
  await selected.getByTestId("next-step-button").click();
  await expect(selected.getByTestId("current-step")).toContainText("1 /");
  await selected.getByRole("button", { name: "Save algorithm" }).click();
  await selected.getByRole("link", { name: "Open in Library" }).click();
  await expect(page.getByRole("heading", { name: "Algorithm Library" })).toBeVisible();
  await expect(page.locator("section[aria-labelledby=algorithm-title]").getByText(algorithm, { exact: true })).toBeVisible();
  await primary.getByRole("link", { name: "Demo", exact: true }).click();
  await expect(examples.getByRole("heading", { name: "例を選ぶ" })).toBeVisible();
});
