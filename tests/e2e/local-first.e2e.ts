import { expect, test, type Page } from "@playwright/test";
import Cube from "cubejs";
import { SOLVED_STATE, applyMoves, type Move } from "@/lib/cube/moves";
import { createScannerDraftHandoffV1, serializeScannerDraftHandoffV1, SCANNER_DRAFT_HANDOFF_STORAGE_KEY_V1 } from "@/lib/ui/scannerDraftHandoffV1";
import type { CubeDraftTokenV1 } from "@/lib/ui/cubeDraftV1";
import { saveSolverCandidate, LIBRARY_STORAGE_KEY, type LibraryStorage } from "@/lib/algorithm-library/algorithmLibrary";
import { METHOD_LIBRARY_KEY, saveMethodCandidate } from "@/lib/algorithm-library/methodLibrary";
import { searchSubstep } from "@/lib/cfop-solver/substep-search";
import { searchGoal, type GoalRequest } from "@/lib/goal-search/search";
import type { SubstepRequest } from "@/lib/cfop-solver/substep-types";

const fixture = new Cube().move("R U2 F2 U' F L2 F' R U2").asString();
const prohibited = /^\/api\/(?:evaluate|cfop(?:\/alternatives)?|saved-analyses(?:\/.*)?|procedure-logs(?:\/.*)?)$/;

async function intercept(page: Page) {
  const intercepted: string[] = [];
  await page.route(url => prohibited.test(url.pathname), async route => {
    intercepted.push(route.request().method() + " " + new URL(route.request().url()).pathname);
    await route.abort();
  });
  return intercepted;
}

async function english(page: Page) {
  await page.getByRole("button", {name:"English",exact:true}).click();
}

async function waitForResult(page: Page, name: RegExp) {
  await expect(page.getByRole("button",{name})).toBeEnabled({timeout:40_000});
}

function legacyRecords() {
  const values: Record<string,string> = {};
  const storage: LibraryStorage = {getItem:key => values[key] ?? null, setItem:(key,value) => { values[key] = value; }};
  const request: SubstepRequest = {facelets:new Cube().move("R U R'").asString(), stage:"f2l", slot:"FR", down:"D",front:"F",slices:false,depth:"standard"};
  const cfop = searchSubstep(request);
  saveSolverCandidate(storage, request, cfop.frameColors, cfop.candidates[0]);
  for (const [method,id,scramble] of [["roux","lse","M U M2"],["zz","eocross","F R"]] as const) {
    const input: GoalRequest = { goal:{method,id,version:1}, facelets:new Cube().move(scramble).asString(),
      basis:"spatial",down:"D",front:"F",slot:null,depth:"standard" };
    const result = searchGoal(input);
    saveMethodCandidate(storage, input, result, result.candidates[0]);
  }
  return values;
}

test("guest computation, migration, trainer, metadata, and portable backups are local", async ({page, browser}, info) => {
  test.setTimeout(120_000);
  const blocked = await intercept(page);
  const seed = legacyRecords();
  await page.addInitScript(({seed}) => {
    if (!localStorage.getItem("fixture.seeded")) {
      for (const [key,value] of Object.entries(seed)) localStorage.setItem(key,value);
      localStorage.setItem("fixture.seeded","true");
    }
  }, {seed});
  await page.goto("/library");
  await english(page);
  await expect(page.getByRole("heading",{name:"Algorithm Library"})).toBeVisible();
  await expect(page.getByRole("button",{name:"Start practice",exact:true})).toHaveCount(3);
  await page.getByRole("button",{name:"Start practice",exact:true}).first().click();
  await page.getByRole("button",{name:"Practice untimed"}).click();
  await page.getByRole("button",{name:"Record success"}).click();
  await expect(page.getByText("Success recorded",{exact:false})).toBeVisible();
  await page.goto("/library");
  await page.locator("summary").getByText("Search history",{exact:true}).click();
  const historySetting = page.getByRole("checkbox",{name:"Keep search history in this browser"});
  await historySetting.click();
  await expect(historySetting).toBeChecked();

  await page.goto(`/solver?facelets=${fixture}`);
  const solve = page.getByRole("button",{name:/^Solve ·/});
  await solve.click();
  await expect(page.getByTestId("complete-candidate")).toHaveCount(4,{timeout:40_000});
  await waitForResult(page,/^Solve ·/);
  const solution = (await page.getByTestId("moves-display").innerText()).trim();
  expect(applyMoves(fixture,solution.split(" ") as Move[])).toBe(SOLVED_STATE);
  await page.getByRole("button",{name:"3D",exact:true}).click();
  await expect(page.getByTestId("spatial-cube").locator("[data-color]")).toHaveCount(54);
  await page.getByRole("button",{name:"Last",exact:true}).click();
  await expect(page.getByTestId("playback-facelets")).toHaveText(SOLVED_STATE);
  await page.getByRole("button",{name:"Save selected solution to Library"}).click();
  await page.getByRole("link",{name:"Open in Library"}).click();
  const detail = page.locator(".local-library-detail");
  const peer = await page.context().newPage();
  const peerBlocked = await intercept(peer);
  await peer.goto(new URL("/library",page.url()).href);
  await expect(peer.locator(".library-list").getByRole("heading",{name:/CFOP · PLL · \d+ HTM/})).toBeVisible();
  await detail.getByRole("textbox",{name:"Name"}).fill("Local CFOP fixture");
  await detail.getByRole("textbox",{name:"Tags"}).fill("study, proof");
  await detail.getByRole("checkbox",{name:"Favorite"}).check();
  await detail.getByRole("button",{name:"Save changes"}).click();
  await expect(peer.locator(".library-list").getByRole("heading",{name:"Local CFOP fixture"})).toBeVisible();
  expect(peerBlocked).toEqual([]);
  await peer.close();
  await page.reload();
  await expect(detail.getByRole("heading",{name:"Local CFOP fixture"})).toBeVisible();
  await page.locator(".library-filters").getByLabel("Tags").selectOption("study");
  await expect(page.locator(".library-list li")).toHaveCount(1);

  await page.goto(`/solver?facelets=${fixture}`);
  await page.getByRole("radio",{name:"Partial solve",exact:true}).check();
  await solve.click();
  await waitForResult(page,/^Solve ·/);
  await expect(page.getByTestId("complete-candidate")).toHaveCount(1);
  await expect(page.getByText("Verified goal CROSS",{exact:true})).toBeVisible();

  await page.goto("/evaluate");
  const handoff = serializeScannerDraftHandoffV1(createScannerDraftHandoffV1([...fixture] as CubeDraftTokenV1[]));
  await page.evaluate(({key,handoff}) => sessionStorage.setItem(key,handoff), {key:SCANNER_DRAFT_HANDOFF_STORAGE_KEY_V1,handoff});
  await page.reload();
  await page.getByRole("button",{name:"Run evaluation",exact:true}).click();
  const result = page.getByTestId("result-shell");
  await expect(result.getByText("Browser-generated result",{exact:true})).toBeVisible({timeout:40_000});
  await expect(result.getByRole("heading",{name:"Domain Demand",exact:true})).toBeVisible();
  await result.getByRole("button",{name:"Generate CFOP solution"}).click();
  await expect(result.getByText("Verified CFOP phase solution",{exact:false})).toBeVisible({timeout:30_000});
  await page.getByRole("button",{name:"Save analysis to Library",exact:true}).click();
  await expect(page.getByText("Saved in this browser.",{exact:false})).toBeVisible();
  await page.getByRole("link",{name:"Open in Library"}).click();
  await expect(page.locator(".local-library-detail").getByRole("heading",{name:"Domain Demand",exact:true})).toBeVisible();
  await expect(page.locator(".library-list").getByText("CFOP · CROSS",{exact:true})).toBeVisible();
  await page.locator("summary").getByText("Search history",{exact:true}).click();
  await page.getByRole("button",{name:"Clear search history"}).click();
  await expect(page.locator(".library-list").getByText("CFOP · CROSS",{exact:true})).toHaveCount(0);
  await expect(page.locator(".library-list").getByRole("heading",{name:"Local CFOP fixture"})).toBeVisible();
  await page.getByText("Backup and restore",{exact:true}).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button",{name:"Export local Library backup"}).click();
  const path = info.outputPath("local-backup.json");
  await (await download).saveAs(path);

  const fresh = await browser.newContext();
  try {
    const destination = await fresh.newPage();
    const restoreBlocked = await intercept(destination);
    await destination.goto(new URL("/library",page.url()).href);
    await english(destination);
    await destination.getByText("Backup and restore",{exact:true}).click();
    const picker = destination.locator('input[type="file"]');
    await picker.setInputFiles(path);
    await expect(destination.getByText(/Added 5; kept 0/)).toBeVisible();
    await picker.setInputFiles(path);
    await expect(destination.getByText(/Added 0; kept 5/)).toBeVisible();
    await expect(destination.getByRole("heading",{name:"Local CFOP fixture"})).toBeVisible();
    await destination.locator(".library-filters").getByLabel("Record type").selectOption("training");
    await expect(destination.getByText(/1 \/ 1 successful/)).toBeVisible();
    expect(restoreBlocked).toEqual([]);
  } finally { await fresh.close(); }

  const originals = await page.evaluate(keys => Object.fromEntries(keys.map(key => [key,localStorage.getItem(key)])),
    [LIBRARY_STORAGE_KEY,METHOD_LIBRARY_KEY]);
  expect(originals).toEqual(seed);
  expect(blocked).toEqual([]);
});

test("uses one local search worker per active workflow and cancels extended exploration", async ({page}, info) => {
  test.setTimeout(90_000);
  const blocked = await intercept(page);
  await page.goto("/solver?example=human-execution-v1");
  await english(page);
  await expect(page.getByLabel("Time budget")).toHaveValue("standard");
  await page.getByLabel("Time budget").selectOption("extended");
  await page.getByRole("radio",{name:"Facelets",exact:true}).check();
  await page.getByTestId("state-string-input").fill("RUBRUULBBUFURRRRRRUULFFFFFFDDDDDDDDDFUFLLLLLLRLUBBBBBB");
  await page.getByText("Advanced settings",{exact:true}).click();
  await page.getByLabel("Search depth limit").selectOption("deep");
  const search = page.getByRole("button",{name:/^Search ·/});
  let workers = 0;
  page.on("worker", () => { workers++; });
  await search.click();
  await expect(page.getByTestId("substep-results").getByRole("table",{name:"Retained candidates"})).toBeVisible({timeout:40_000});
  await page.getByTestId("substep-results").getByRole("button",{name:"Replay and analyse",exact:true}).first().click();
  await page.getByTestId("next-step-button").click();
  const spare = await page.context().newPage();
  await spare.goto("/help");
  await spare.bringToFront();
  console.log("Background visibility during exploration:", await page.evaluate(() => document.visibilityState));
  await page.bringToFront();
  await spare.close();
  await page.getByRole("button",{name:"日本語",exact:true}).click();
  await expect(page.getByTestId("current-step")).toContainText("1 /");
  await page.getByRole("button",{name:"Cancel search",exact:true}).click({timeout:5_000});
  await expect(page.getByTestId("substep-results").getByRole("status").first()).toContainText("探索を中止", {timeout:3_000});
  await expect(page.getByTestId("current-step")).toContainText("1 /");
  expect(workers).toBe(1);
  await page.screenshot({path:info.outputPath("cancelled-local-search.png")});
  await english(page);
  for (const [id,name] of [["roux-lse","LSE"],["zz-eocross","EOCross"]] as const) {
    await page.goto(`/solver?example=${id}-v1`);
    await page.getByRole("button",{name:`Search · ${name}`}).click();
    await expect(page.getByTestId("method-proof")).toContainText("Proven shortest",{timeout:30_000});
    await expect(page.getByTestId("substep-results").getByRole("table",{name:"Retained candidates"})).toBeVisible();
  }
  expect(blocked).toEqual([]);
});

test("cloud record routes still require account access", async ({page, request}) => {
  for (const [route, heading] of [
    ["/saved", "Sign in to view saved analyses"],
    ["/logs", "Sign in to view saved procedures"],
  ]) {
    await page.goto(route);
    await english(page);
    await expect(page.getByRole("heading",{name:heading})).toBeVisible();
  }
  for (const path of ["/api/saved-analyses", "/api/procedure-logs"]) {
    const result = await request.get(path);
    expect(result.status()).toBe(401);
    expect(await result.json()).toMatchObject({error:{code:"UNAUTHORIZED"}});
  }
});

test("Evaluate reaches the compatibility API only after opt-in", async ({page}) => {
  test.skip(process.env.AES_EXPECT_COMPATIBILITY !== "1", "Requires a server started with AES_SERVER_COMPUTATION=1.");
  const requests: string[] = [];
  page.on("request", request => {
    if (new URL(request.url()).pathname === "/api/evaluate") requests.push(request.method());
  });
  await page.goto("/evaluate");
  await english(page);
  await page.getByRole("button",{name:"Load solved example"}).click();
  const compatibility = page.getByRole("checkbox",{name:"Send this cube to the server in compatibility mode"});
  await expect(compatibility).not.toBeChecked();
  await compatibility.check();
  const response = page.waitForResponse(response => new URL(response.url()).pathname === "/api/evaluate");
  await page.getByRole("button",{name:"Run evaluation",exact:true}).click();
  const evaluated = await response;
  expect(evaluated.ok()).toBe(true);
  const {result} = await evaluated.json();
  expect(result.domainDemand).toMatchObject({schemaId:"SPEC-DM-001",architecture:"P-C"});
  await expect(page.getByTestId("result-shell").getByRole("heading",{name:"Domain Demand",exact:true})).toBeVisible();
  expect(requests).toEqual(["POST"]);
});
