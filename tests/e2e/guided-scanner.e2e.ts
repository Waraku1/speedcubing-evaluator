import {test,expect} from "@playwright/test";
test("guided scanner is available without model download or camera auto-start",async({page})=>{
 const requests:string[]=[];page.on("request",r=>{if(/\.onnx(?:$|\?)/.test(r.url()))requests.push(r.url());});
 await page.goto("/detect");await page.locator('a[href="/detect/guided"]').click();
 await expect(page.locator("[data-guided-scanner]")).toBeVisible();
 await expect(page.locator("video")).toHaveJSProperty("srcObject",null);expect(requests).toEqual([]);
});
