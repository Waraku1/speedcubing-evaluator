import { openFacelets, openAdvanced, openResearchExports } from "./helpers/solver-controls";
import { expect, test } from "@playwright/test";
import Cube from "cubejs";

test("inspects instructional v2 traces and reanalyzes the saved algorithm", async ({ page }) => {
  const input = new Cube().move("F' U F").asString();
  await page.goto("/solver");
  await openFacelets(page);
  await page.getByTestId("state-string-input").fill(input);
  await page.getByRole("radio", { name: "F2L", exact: true }).check();
  await openAdvanced(page);
  await page.getByLabel("Comparison model").selectOption("v2");
  await page.getByLabel("Search strategy").selectOption("multi-objective");
  const search = page.getByRole("button", { name: /^Search ·/ });
  await search.click();
  await expect(search).toBeEnabled({ timeout: 10_000 });
  const results = page.getByTestId("substep-results");
  console.log("v2 Standard:", await results.getByRole("status").first().textContent());
  console.log("v2 retained:", await results.getByText(/探索時の保持/).textContent());
  await expect(results.getByText("Proven shortest", { exact: true }).locator("..")).toContainText("3");
  await expect(results.getByLabel("Execution observation")).toHaveValue("driveEngagements");
  const dot = results.getByRole("button", { name: /^F' U' F, 3 turns, Drive Engagements 3.000/ });
  await dot.press("Enter");
  const trace = page.getByRole("region", { name: "Evidence-grounded execution trace" });
  await expect(trace.getByText("3/3 actions use catalog techniques.")).toBeVisible();
  await trace.getByText(/Instructional sources/).click();
  await expect(trace.getByRole("link", { name: /CV-ADVANCED/ }).first()).toHaveAttribute("href", /advancedfingertricks/);
  await trace.getByText("Primitive action timeline").click();
  await expect(trace.getByText("R_LITTLE", { exact: true }).first()).toBeVisible();
  const select = trace.getByLabel("Technique trace");
  const first = await select.inputValue();
  await select.selectOption({ label: "Alternative trace 1" });
  expect(await select.inputValue()).not.toBe(first);

  await page.getByTestId("next-step-button").click();
  await expect(page.getByTestId("current-step")).toHaveText("1 / 3 · F'");
  await results.getByRole("row").filter({ has: page.getByText("F' U' F", { exact: true }) })
    .getByRole("button", { name: "Save algorithm" }).click();
  await page.getByRole("link", { name: "Open in Library" }).click();
  await page.getByText("Experimental execution and research observations", { exact: true }).click();
  await page.getByRole("combobox", { name: "Execution model", exact: true }).selectOption("v2");
  await expect(page.getByRole("region", { name: "Evidence-grounded execution trace" })
    .getByText("3/3 actions use catalog techniques.")).toBeVisible();
  await page.getByLabel("Observed preparation events").fill("0");
  await page.getByRole("button", { name: "Record research observation" }).click();
  await expect(page.getByText("Research observation saved.")).toBeVisible();
  const exportFile = page.waitForEvent("download");
  await openResearchExports(page);
  await page.getByRole("button", { name: "Export v2 research JSON" }).click();
  expect((await exportFile).suggestedFilename()).toBe("aes-execution-research-v2.json");
});
