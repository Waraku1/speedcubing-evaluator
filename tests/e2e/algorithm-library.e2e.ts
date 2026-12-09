import { openFacelets } from "./helpers/solver-controls";
import { expect, test } from "@playwright/test";
import Cube from "cubejs";

test("saves Solver notation, practices it, and restores progress after reload", async ({ page }) => {
  const algorithm = "M2 U M2 U2 M2 U M2";
  const cube = new Cube().move(algorithm);
  const state = cube.move(cube.upright()).asString();
  const workers: string[] = [];
  page.on("worker", worker => workers.push(worker.url()));

  await page.goto("/solver");
  await openFacelets(page);
  await page.getByTestId("state-string-input").fill(state);
  await page.getByRole("radio", { name: "PLL", exact: true }).check();
  await page.getByRole("button", { name: /Search ·/ }).click();
  const row = page.getByRole("row").filter({ has: page.getByText(algorithm, { exact: true }) });
  const save = row.getByRole("button", { name: "Save algorithm" });
  await save.click();
  await expect(page.getByText("このブラウザーに保存しました。")).toBeVisible();
  await save.click();
  await expect(page.getByText("すでに Library に保存されています。")).toBeVisible();
  await page.getByRole("link", { name: "Open in Library" }).click();
  await expect(page).toHaveURL(/\/library#/);
  const detail = page.locator("section[aria-labelledby=algorithm-title]");
  await expect(detail.getByText(algorithm, { exact: true })).toBeVisible();
  const experimental = detail.getByRole("checkbox", { name: /Experimental Slice Demand/ });
  await expect(experimental).not.toBeChecked();
  await experimental.check();
  await expect(detail.getByText("3.840", { exact: true })).toBeVisible();
  await detail.getByRole("button", { name: "Next action" }).click();
  await expect(detail.getByText("1 / 7 · M2")).toBeVisible();
  await detail.getByLabel("Name", { exact: true }).fill("H-perm practice");
  await detail.getByLabel("Notes").fill("Match centers before starting.");
  await detail.getByLabel("Learning status").selectOption("Learning");
  await detail.getByRole("button", { name: "Save changes" }).click();
  await expect(detail.getByRole("heading", { name: "H-perm practice" })).toBeVisible();

  await detail.getByRole("button", { name: "Start practice" }).click();
  const practice = page.getByRole("region", { name: "Practice algorithm" });
  await expect(practice.getByRole("img", { name: "Required practice starting state" })).toBeVisible();
  await expect(page.getByText(algorithm, { exact: true })).toHaveCount(0);
  await practice.getByRole("button", { name: "Start timer" }).click();
  await practice.getByRole("button", { name: "Reset timer" }).click();
  await practice.getByRole("button", { name: "Start timer" }).click();
  await practice.getByRole("button", { name: "Stop timer" }).click();
  await practice.getByRole("button", { name: "Record success" }).click();
  await expect(practice.getByText(/1 \/ 1 successful · Timed successes 1/)).toBeVisible();
  await practice.getByRole("button", { name: "Reveal algorithm" }).click();
  await expect(practice.getByText(algorithm, { exact: true })).toBeVisible();

  await page.reload();
  const saved = page.getByRole("region", { name: /Saved algorithms/ });
  await expect(saved.getByRole("heading", { name: "H-perm practice" })).toBeVisible();
  await expect(saved.getByText("Learning", { exact: true })).toBeVisible();
  await expect(saved.getByText("Match centers before starting.")).toBeVisible();
  await expect(saved.getByText(/1 \/ 1 successful · Timed successes 1 · Best \d+\.\d{3} s/)).toBeVisible();
  expect(workers).toHaveLength(1);
});
