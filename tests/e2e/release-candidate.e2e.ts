import { expect, test } from "@playwright/test";

test("the public build has a compact bilingual workbench and accessible cloud record entry points", async ({page}) => {
  await page.setViewportSize({width:390, height:844});
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang","ja");
  await page.getByRole("button",{name:"English",exact:true}).click();
  await expect(page.locator("html")).toHaveAttribute("lang","en");
  const nav = page.getByRole("navigation",{name:"Primary"});
  await expect(nav.getByRole("link")).toHaveText(["Solver","Scanner","Library"]);
  await expect(page.getByRole("heading",{name:"Solver",exact:true})).toBeVisible();
  await nav.getByRole("link",{name:"Solver",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Solver",exact:true})).toBeVisible();
  const guide = page.locator("main details.quick-guide").first();
  await guide.getByText("Quick Guide",{exact:true}).click();
  await expect(guide).toHaveAttribute("open","");
  await expect(guide.locator("p").first()).toBeVisible();
  await page.getByRole("button",{name:"Open help for this page",exact:true}).click();
  const help = page.getByRole("dialog");
  await expect(help).toBeVisible();
  await help.getByRole("link",{name:"Open in the product guide",exact:true}).first().click();
  await expect(page).toHaveURL(/\/help#/);
  await expect(page.getByRole("heading",{name:"Product Guide",exact:true})).toBeVisible();
  await nav.getByRole("link",{name:"Library",exact:true}).click();
  await page.locator("summary").getByText("Cloud records",{exact:true}).click();
  const cloud = page.getByRole("navigation",{name:"Cloud records"});
  await expect(cloud.locator('a[href="/saved"]')).toBeVisible();
  await expect(cloud.locator('a[href="/logs"]')).toBeVisible();
  await cloud.locator('a[href="/saved"]').click();
  await expect(page.getByRole("heading",{name:"Sign in to view saved analyses"})).toBeVisible();
  for (const [path, en] of [["/privacy","Privacy"],["/licenses","Licenses"]]) {
    await page.locator(`.site-footer a[href="${path}"]`).click();
    await expect(page.getByRole("heading",{name:en,exact:true})).toBeVisible();
    await page.getByRole("button",{name:"日本語",exact:true}).click();
    await expect(page.locator("html")).toHaveAttribute("lang","ja");
    await expect(page.getByRole("heading",{name:en,exact:true})).toBeVisible();
    if (path === "/privacy") {
      await expect(page.getByText("通常の解法探索と分析は端末で動作し", {exact:false})).toBeVisible();
    } else {
      await expect(page.getByRole("link",{name:"このビルドのアプリケーションソース",exact:true})).toBeVisible();
    }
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
  await page.goto("/evaluate");
  await expect(page.getByRole("checkbox",{name:/server in compatibility mode/})).toHaveCount(0);
  await expect(page.getByText("Server compatibility mode is disabled.",{exact:false})).toBeVisible();
  for (const path of ["/api/evaluate", "/api/cfop", "/api/cfop/alternatives"]) {
    const reply = await request.post(path,{data:{}});
    expect(reply.status()).toBe(503);
    expect(await reply.json()).toMatchObject({schemaVersion:"1.0",error:{code:"SERVER_COMPUTATION_DISABLED",retryable:false}});
  }
  for (const path of ["/models/cube_pose.284726d2638cc8ba.onnx", "/models/aes-scanner-v1.284726d2638cc8ba.onnx", "/cube_image.png"]) {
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
  expect(assets).toEqual([]);
  expect((await request.get("/third-party-notices/aes.txt")).status()).toBe(200);
});

test("offers the exact application source and bilingual Scanner provenance", async ({ page, request }) => {
  const repository = "https://github.com/Waraku1/aes-public-source";
  await page.goto("/licenses");
  const en = page.getByRole("button", { name: "English", exact: true });
  await en.click();
  const sourceLink = page.getByRole("link", { name: "Application source for this build", exact: true });
  const applicationSource = await sourceLink.getAttribute("href");
  expect(applicationSource).toMatch(/^https:\/\/github\.com\/Waraku1\/aes-public-source\/tree\/snapshot-[0-9a-f]{40}$/);
  const snapshot = applicationSource!.split("/").at(-1)!;
  const sha = snapshot.slice("snapshot-".length);
  if (process.env.AES_EXPECT_BUILD_COMMIT) expect(sha).toBe(process.env.AES_EXPECT_BUILD_COMMIT);
  await expect(page.getByRole("link", { name: "Download source archive for this build" }))
    .toHaveAttribute("href", `${repository}/archive/refs/heads/${snapshot}.tar.gz`);
  const provenance = page.getByRole("link", { name: "Model provenance, modification instructions and source status" });
  await expect(provenance).toHaveAttribute("href", `${repository}/blob/${snapshot}/docs/legal/SR04_MODEL_SOURCE.md`);
  await expect(page.getByText("Public downloads are on hold.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "日本語", exact: true }).click();
  await expect(page.getByRole("link", { name: "このビルドのアプリケーションソース", exact: true }))
    .toHaveAttribute("href", applicationSource!);
  await expect(page.getByRole("link", { name: "モデルの出典・変更手順・対応ソースの状況", exact: true })).toBeVisible();
  for (const path of ["agpl-3.0.txt", "aes.txt", "runtime-dependencies.txt", "onnxruntime-third-party.txt", "scanner-model.txt"]) {
    expect((await request.get(`/third-party-notices/${path}`)).status()).toBe(200);
  }
});
