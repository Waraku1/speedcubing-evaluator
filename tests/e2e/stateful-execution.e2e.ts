import { openFacelets, openAdvanced, openResearchExports } from "./helpers/solver-controls";
import { expect, test } from "@playwright/test";
import Cube from "cubejs";

test("compares modeled execution, saves playback and records an independent research observation", async ({ page }) => {
  const algorithm = "R U' R'";
  const facelets = new Cube().move("R U R'").asString();
  await page.goto("/solver");
  await openFacelets(page);
  await page.getByTestId("state-string-input").fill(facelets);
  await page.getByRole("radio", { name: "F2L", exact: true }).check();
  await openAdvanced(page);
  const model = page.getByLabel("Comparison model");
  await expect(model).toHaveValue("legacy");
  await model.selectOption("stateful");
  await page.getByLabel("Starting grip").selectOption("right-anchor");
  await page.getByLabel("Search strategy").selectOption("multi-objective");
  await page.getByRole("checkbox", { name: "Include Wide Moves" }).check();
  await page.getByRole("checkbox", { name: "Include Cube Rotations" }).check();

  const search = page.getByRole("button", { name: /^Search ·/ });
  await search.click();
  await expect(search).toBeEnabled({ timeout: 10_000 });
  const results = page.getByTestId("substep-results");
  console.log("Stateful Standard:", await results.getByRole("status").first().textContent());
  console.log("Coverage:", await results.getByText(/探索時の保持/).textContent());
  await expect(results.getByText("Proven shortest", { exact: true }).locator("..")).toContainText("3");
  await expect(results.getByLabel("Execution observation")).toHaveValue("fingerEngagements");
  const point = results.getByRole("button", { name: /^R U' R', 3 turns, Finger Engagements 3.000/ });
  await point.press("Enter");
  const detail = page.getByRole("region", { name: "選択した候補" });
  await expect(detail.getByText(/Techniques modeled for 3\/3 actions/)).toBeVisible();
  await detail.getByText("Per-action execution trace", { exact: true }).click();
  await expect(detail.getByText("r-left-assist", { exact: false }).first()).toBeVisible();
  await detail.getByTestId("next-step-button").click();
  await expect(page.getByTestId("current-step")).toHaveText("1 / 3 · R");

  await page.getByLabel("Starting grip").selectOption("neutral");
  await expect(results.getByText(/保持候補の再分析/)).toBeVisible();
  await expect(detail.getByText(/Finger Engagements: 5/)).toBeVisible();
  await expect(page.getByTestId("current-step")).toHaveText("1 / 3 · R");
  await results.getByRole("row").filter({ has: page.getByText(algorithm, { exact: true }) })
    .getByRole("button", { name: "Save algorithm" }).click();
  await page.getByRole("link", { name: "Open in Library" }).click();

  const research = page.getByText("Experimental execution and research observations", { exact: true });
  await research.click();
  await page.getByLabel("Starting grip").selectOption("right-anchor");
  await expect(page.getByText(/Techniques modeled for 3\/3 actions/)).toBeVisible();
  await page.getByLabel("Execution technique notes").fill("Right-anchor test");
  await page.getByLabel("Self-reported execution time (seconds)").fill("1.25");
  await page.getByLabel("Observed grip changes").fill("0");
  await page.getByRole("button", { name: "Record research observation" }).click();
  await expect(page.getByText("Research observation saved.")).toBeVisible();

  const exported = page.waitForEvent("download");
  await openResearchExports(page);
  await page.getByRole("button", { name: "Export research JSON" }).click();
  const download = await exported;
  expect(download.suggestedFilename()).toBe("aes-execution-research-v1.json");
  const stream = await download.createReadStream();
  const json: Buffer[] = [];
  for await (const chunk of stream) json.push(chunk);
  expect(JSON.parse(Buffer.concat(json).toString())).toMatchObject({ version: 1, entries: [{
    algorithm: { algorithm, inputFacelets: facelets }, executionTimeMs: 1250, gripChanges: 0, preparationBreaks: null,
    evidence: { executionTimeMs: "SELF_REPORTED", gripChanges: "OBSERVED", preparationBreaks: "UNKNOWN" },
  }] });

  await page.reload();
  await research.click();
  await page.getByText("Saved research observations (1)", { exact: true }).click();
  await expect(page.getByText("Right-anchor test")).toBeVisible();
});
