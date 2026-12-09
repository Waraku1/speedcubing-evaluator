import { openFacelets, openAdvanced, openResearchExports } from "./helpers/solver-controls";
import { expect, test } from "@playwright/test";
import Cube from "cubejs";

test("inspects and saves a v2.1 wrist sequence for Library reanalysis", async ({ page }) => {
  await page.goto("/solver");
  await openFacelets(page);
  await page.getByTestId("state-string-input").fill(new Cube().move("R U R'").asString());
  await page.getByRole("radio", { name: "F2L", exact: true }).check();
  await openAdvanced(page);
  await page.getByLabel("Comparison model").selectOption("v2.1");
  await page.getByLabel("Search strategy").selectOption("multi-objective");
  const search = page.getByRole("button", { name: /^Search ·/ });
  await search.click();
  await expect(search).toBeEnabled({ timeout: 10_000 });

  const results = page.getByTestId("substep-results");
  await expect(results.getByText("Proven shortest", { exact: true }).locator("..")).toContainText("3");
  await expect(results.getByLabel("Execution observation")).toHaveValue("driveEvents");
  await results.getByRole("button", { name: /^R U' R', 3 turns, Drive Events 3.000/ }).press("Enter");
  const trace = page.getByRole("region", { name: "Evidence-grounded v2.1 execution trace" });
  await trace.getByText("Primitive action timeline").click();
  await expect(trace.getByText(/DRIVE · WRIST_DRIVE/).first()).toBeVisible();
  await expect(trace.getByText("COMPATIBLE", { exact: true }).first()).toBeVisible();
  await trace.getByText(/Instructional sources/).click();
  await expect(trace.getByRole("link", { name: /RUWIX-FINGERTRICKS/ }).first()).toHaveAttribute("href", /ruwix.com.*fingertricks/);
  await page.getByTestId("next-step-button").click();
  await expect(page.getByTestId("current-step")).toHaveText("1 / 3 · R");

  await results.getByRole("row").filter({ has: page.getByText("R U' R'", { exact: true }) })
    .getByRole("button", { name: "Save algorithm" }).click();
  await page.getByRole("link", { name: "Open in Library" }).click();
  await page.getByText("Experimental execution and research observations", { exact: true }).click();
  await page.getByRole("combobox", { name: "Execution model", exact: true }).selectOption("v2.1");
  await expect(page.getByRole("region", { name: "Evidence-grounded v2.1 execution trace" })
    .getByText(/3\/3 actions use catalog techniques/)).toBeVisible();
  await page.getByLabel("Observed drive events").fill("3");
  await page.getByRole("button", { name: "Record research observation" }).click();
  await expect(page.getByText("Research observation saved.")).toBeVisible();
  const download = page.waitForEvent("download");
  await openResearchExports(page);
  await page.getByRole("button", { name: "Export v2.1 research JSON" }).click();
  expect((await download).suggestedFilename()).toBe("aes-execution-research-v2.1.json");
});
