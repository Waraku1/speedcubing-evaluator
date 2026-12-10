import type { Page } from "@playwright/test";

export async function openFacelets(page: Page) {
  const mode = page.getByRole("radio", { name: "Facelets", exact: true });
  if (!await mode.isChecked()) await mode.check();
}
export async function openAdvanced(page: Page) {
  const details = page.locator("details.search-advanced");
  if (!await details.evaluate(element => (element as HTMLDetailsElement).open)) {
    await details.locator("summary").click();
  }
}
export async function openResearchExports(page: Page) {
  await page.getByText("研究データの書き出し", { exact: true }).click();
}
