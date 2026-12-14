import { expect, test } from "@playwright/test";

test("old research URLs are removed and the guided demo is reachable from Help", async ({page, request}) => {
  for (const path of ["/research", "/research/benchmarks"]) {
    expect((await request.get(path)).status()).toBe(404);
  }
  await page.goto("/");
  await page.getByRole("button", {name:"English", exact:true}).click();
  const primary = page.getByRole("navigation", {name:"Primary"});
  await expect(primary.getByRole("link", {name:/Research|Benchmarks|Demo/})).toHaveCount(0);
  await page.locator("main").getByRole("link", {name:/^Guided Demo$/i}).click();
  await expect(page).toHaveURL(/\/demo$/);
  await expect(page.getByRole("heading", {name:/^Guided Demo$/i, exact:true})).toBeVisible();
  await expect(page.locator('main a[href^="/solver?example="]')).toHaveCount(4);
  await page.locator("main").getByRole("link", {name:/^Product Guide$/i}).click();
  await expect(page).toHaveURL(/\/help$/);
  await page.locator('main a[href="/demo"]').click();
  await page.locator('main a[href^="/solver?example="]').first().click();
  await expect(page.getByTestId("loaded-example")).toBeVisible();
});
