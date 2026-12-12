import { expect, test } from "@playwright/test";

test("the public build has a compact bilingual workbench and accessible cloud record entry points", async ({page}) => {
  await page.setViewportSize({width:390, height:844});
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang","ja");
  await page.getByRole("button",{name:"English",exact:true}).click();
  await expect(page.locator("html")).toHaveAttribute("lang","en");
  const nav = page.getByRole("navigation",{name:"Primary"});
  await expect(nav.getByRole("link")).toHaveText(["Evaluate","Solver","Library"]);
  await expect(page.getByRole("heading",{name:"Enter the cube state",exact:true})).toBeInViewport();
  await nav.getByRole("link",{name:"Solver",exact:true}).click();
  await expect(page.getByRole("heading",{name:"CFOP Solver",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Open help for this page"}).click();
  const help = page.getByRole("dialog");
  await expect(help).toBeVisible();
  await help.getByRole("link",{name:"Open in the product guide"}).first().click();
  await expect(page.getByRole("heading",{name:"Product guide",exact:true})).toBeVisible();
  await nav.getByRole("link",{name:"Library",exact:true}).click();
  await page.locator("summary").getByText("Cloud records",{exact:true}).click();
  const cloud = page.getByRole("navigation",{name:"Cloud records"});
  await expect(cloud.locator('a[href="/saved"]')).toBeVisible();
  await expect(cloud.locator('a[href="/logs"]')).toBeVisible();
  await cloud.locator('a[href="/saved"]').click();
  await expect(page.getByRole("heading",{name:"Sign in to view saved analyses"})).toBeVisible();
  for (const [path, en, ja] of [["/privacy","Privacy","プライバシー"],["/licenses","Licenses","ライセンス"]]) {
    await page.locator(`.site-footer a[href="${path}"]`).click();
    await expect(page.getByRole("heading",{name:en,exact:true})).toBeVisible();
    await page.getByRole("button",{name:"日本語",exact:true}).click();
    await expect(page.getByRole("heading",{name:ja,exact:true})).toBeVisible();
    await page.getByRole("button",{name:"English",exact:true}).click();
  }
  for (const path of ["/","/solver","/library","/help"]) {
    await page.setViewportSize({width:320,height:800});
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await page.getByRole("button",{name:"日本語",exact:true}).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  }
});

test("the default release refuses server compute and omits the scanner model and illustration", async ({page, request}) => {
  await page.goto("/");
  await page.getByRole("button",{name:"English",exact:true}).click();
  await expect(page.getByRole("checkbox",{name:/server in compatibility mode/})).toHaveCount(0);
  await expect(page.getByText("Server compatibility mode is disabled.",{exact:false})).toBeVisible();
  for (const path of ["/api/evaluate", "/api/cfop", "/api/cfop/alternatives"]) {
    const reply = await request.post(path,{data:{}});
    expect(reply.status()).toBe(503);
    expect(await reply.json()).toMatchObject({schemaVersion:"1.0",error:{code:"SERVER_COMPUTATION_DISABLED",retryable:false}});
  }
  for (const path of ["/models/cube_pose.284726d2638cc8ba.onnx", "/cube_image.png"]) {
    expect((await request.get(path)).status()).toBe(404);
  }
  const assets: string[] = [];
  page.on("request", req => {
    if (/\.onnx|\.wasm|\/models\//.test(new URL(req.url()).pathname)) assets.push(req.url());
  });
  await page.goto("/detect");
  await expect(page.getByRole("heading",{name:"Scanner",exact:true})).toBeVisible();
  await expect(page.getByRole("heading",{name:"Local model",exact:true})).toBeVisible();
  const start = page.getByRole("button",{name:"Start camera",exact:true});
  await expect(start).toBeDisabled();
  const input = page.locator('input[type="file"]');
  await input.setInputFiles({name:"invalid.onnx",mimeType:"application/octet-stream",buffer:Buffer.alloc(8)});
  await expect(page.locator('[data-model-status="invalid"]')).toBeVisible();
  await expect(start).toBeDisabled();
  await input.setInputFiles({name:"wrong-digest.onnx",mimeType:"application/octet-stream",buffer:Buffer.alloc(12_770_043)});
  await expect(page.locator('[data-model-status="invalid"]')).toBeVisible();
  await expect(start).toBeDisabled();
  await expect(page.getByRole("button",{name:"Start camera",exact:true})).toHaveCount(0);
  expect(assets).toEqual([]);
  expect((await request.get("/third-party-notices/aes.txt")).status()).toBe(200);
});
