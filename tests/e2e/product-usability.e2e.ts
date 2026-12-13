import {expect,test,type Page} from "@playwright/test";
import Cube from "cubejs";
import {SOLVED_STATE,applyMoves,type Move} from "@/lib/cube/moves";

const fixture = new Cube().move("R U2 F2 U' F L2 F' R U2").asString();

async function localOnly(page: Page) {
  const blocked: string[] = [];
  await page.route(url => /^\/api\/(evaluate|cfop|saved-analyses|procedure-logs)(\/|$)/.test(url.pathname), route => {
    blocked.push(route.request().url());
    return route.abort();
  });
  return blocked;
}

test("unifies navigation and keeps English headings and the editor in both locales", async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto("/");
  await expect(page).toHaveURL(/\/solver$/);
  await expect(page.locator("header nav a")).toHaveText(["Solver","Scanner","Library"]);
  await expect(page.getByRole("heading",{name:"Solver",exact:true})).toBeVisible();
  await expect(page).toHaveTitle(/^Solver [·|] AES$/);
  await expect(page.locator("[data-sticker-editable]")).toHaveCount(48);
  await page.getByRole("button",{name:"Face",exact:true}).click();
  for (const [face,neighbors] of [["U","BRFL"],["R","UBDF"],["F","URDL"],["D","FRBL"],["L","UFDB"],["B","ULDR"]]) {
    await page.getByRole("button",{name:new RegExp("^" + face + " ")}).first().click();
    expect((await page.locator("[data-neighbor]").evaluateAll(nodes => nodes.map(node => node.getAttribute("data-face")))).join("")).toBe(neighbors);
  }
  await page.getByRole("button",{name:"English",exact:true}).click();
  await expect(page).toHaveTitle(/^Solver [·|] AES$/);
  await page.reload();
  await expect(page.getByRole("button",{name:"Face",exact:true})).toHaveAttribute("aria-pressed","true");
  await page.getByRole("button",{name:"Net",exact:true}).click();
  for (const width of [320,390,768,1024,1440,1920]) {
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    const columns = await page.locator(".solver-layout").evaluate(node => getComputedStyle(node).gridTemplateColumns);
    expect(columns.trim().split(/\s+/)).toHaveLength(1);
    const left = await page.locator(".solver-left").boundingBox();
    const right = await page.locator(".solver-right").boundingBox();
    expect(left).not.toBeNull();
    expect(right).not.toBeNull();
    expect(right!.y).toBeGreaterThanOrEqual(left!.y + left!.height - 1);
    expect(Math.abs(right!.width - left!.width)).toBeLessThanOrEqual(1);
    expect(await page.locator('header a[href="/"]').evaluate(node => getComputedStyle(node,"::before").content)).toBe("none");
  }
  await page.goto("/evaluate");
  await expect(page.getByRole("button",{name:"Run evaluation",exact:true})).toBeVisible();
  await page.goto("/help");
  await expect(page.getByRole("heading",{name:"Product Guide",exact:true})).toBeVisible();
  const gallery = await page.locator('img[src^="/guide/"]').evaluateAll(images => images.map(image => image.getAttribute("src")!));
  expect(gallery.length).toBeGreaterThanOrEqual(5);
  for (const source of gallery) expect((await page.request.get(source)).status()).toBe(200);
});

test("Full Solve and Partial Solve replay locally and preserve the 3D controls", async ({page}) => {
  const blocked = await localOnly(page);
  await page.goto(`/solver?facelets=${fixture}`);
  await page.getByRole("button",{name:"English",exact:true}).click();
  const solve = page.getByRole("button",{name:/^Solve ·/});
  await solve.click();
  await expect(page.getByTestId("complete-candidate")).toHaveCount(4,{timeout:35_000});
  await expect(solve).toBeEnabled({timeout:35_000});
  const solution = (await page.getByTestId("moves-display").innerText()).trim();
  expect(applyMoves(fixture,solution.split(" ") as Move[])).toBe(SOLVED_STATE);
  await expect(page.getByRole("button",{name:"3D",exact:true})).toHaveAttribute("aria-pressed","true");
  await expect(page.getByTestId("spatial-cube").locator("[data-color]")).toHaveCount(54);
  await expect(page.locator("[data-playback-group]").first()).toBeVisible();
  await expect(page.locator("[data-playback-group] .playback-tokens button")).toHaveCount(solution.split(/\s+/).length);
  await page.getByRole("button",{name:"2D",exact:true}).click();
  await expect(page.getByRole("button",{name:"2D",exact:true})).toHaveAttribute("aria-pressed","true");
  await page.getByRole("button",{name:"3D",exact:true}).click();
  await expect(page.getByTestId("spatial-cube").locator("[data-color]")).toHaveCount(54);
  await page.getByRole("button",{name:"Last",exact:true}).click();
  await expect(page.getByTestId("playback-facelets")).toHaveText(SOLVED_STATE);
  await page.getByRole("combobox",{name:"Sort complete candidates",exact:true}).selectOption("qtm");
  await page.getByRole("combobox",{name:"Complete candidate direction",exact:true}).selectOption("descending");
  await expect(page.getByTestId("playback-facelets")).toHaveText(SOLVED_STATE);
  await page.getByRole("radio",{name:"Partial solve",exact:true}).check();
  await solve.click();
  await expect(solve).toBeEnabled({timeout:30_000});
  await page.getByRole("button",{name:"English",exact:true}).click();
  await expect(page.getByText("Verified goal CROSS",{exact:true})).toBeVisible();
  expect(blocked).toEqual([]);
});

test("analyzes entered algorithms and weights complete vectors without losing playback", async ({page}) => {
  const blocked = await localOnly(page);
  await page.goto("/solver");
  await page.getByRole("button",{name:"English",exact:true}).click();
  await page.getByRole("button",{name:"Algorithm Analysis",exact:true}).click();
  await page.getByLabel("Algorithms",{exact:true}).fill("R U R'\nR\nM x");
  await page.getByRole("button",{name:"Compare algorithms",exact:true}).click();
  const table = page.getByRole("table",{name:"Retained candidates"});
  await expect(table).toBeVisible();
  await expect(table.getByText("UNKNOWN",{exact:true}).first()).toBeVisible();
  const sort = page.getByRole("combobox",{name:"Sort by",exact:true});
  const direction = page.getByRole("combobox",{name:"Direction",exact:true});
  const metrics = await sort.locator("option").evaluateAll(options => options.map(option => (option as HTMLOptionElement).value));
  for (const [index,metric] of metrics.entries()) {
    await sort.selectOption(metric);
    for (const order of ["ascending","descending"]) {
      await direction.selectOption(order);
      const cells = await table.locator(`tbody tr > td:nth-child(${index + 2})`).allTextContents();
      const values = cells.filter(value => value !== "UNKNOWN").map(Number);
      expect(values).toEqual([...values].sort((a,b) => order === "ascending" ? a - b : b - a));
      expect(cells.slice(values.length)).toEqual(cells.slice(values.length).map(() => "UNKNOWN"));
    }
  }
  await sort.selectOption("turnCount");
  await page.getByRole("combobox",{name:"Direction",exact:true}).selectOption("descending");
  await expect(table.getByRole("rowheader").first()).toHaveText("R U R'");
  await table.getByRole("row").filter({has:page.getByText("R U R'",{exact:true})}).getByRole("button",{name:"Replay and analyse"}).click();
  await page.getByTestId("next-step-button").click();
  await page.getByRole("combobox",{name:"Ranking",exact:true}).selectOption("preference");
  await page.getByRole("button",{name:"Fewer turns",exact:true}).click();
  await expect(table.getByText("Unranked · incomplete or incompatible",{exact:true})).toBeVisible();
  await expect(table.getByRole("rowheader").last()).toHaveText("M x");
  await page.getByLabel("Turns weight",{exact:true}).fill("-1");
  await expect(page.getByRole("alert").filter({hasText:"nonnegative weights"})).toBeVisible();
  await page.getByLabel("Turns weight",{exact:true}).fill("4");
  await expect(page.getByTestId("current-step")).toContainText("1 /");
  await page.locator('[data-testid="substep-results"] summary').getByText("Quick Guide",{exact:true}).click();
  await page.getByRole("button",{name:"日本語",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Algorithm Analysis",exact:true})).toBeVisible();
  await expect(page.getByTestId("current-step")).toContainText("1 /");
  await page.getByRole("button",{name:"English",exact:true}).click();
  await page.setViewportSize({width:320,height:800});
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.getByRole("button",{name:"Run evaluation",exact:true}).click();
  const report = page.getByTestId("result-shell");
  await expect(report.getByRole("heading",{name:"Domain Demand",exact:true})).toBeVisible({timeout:30_000});
  await expect(report.getByText("Request ID",{exact:true})).not.toBeVisible();
  await page.getByRole("button",{name:"Save analysis to Library",exact:true}).click();
  await expect(page.getByRole("link",{name:"Open in Library",exact:true})).toBeVisible();
  expect(blocked).toEqual([]);
});

test("keeps progressive selection pinned and runs the existing Roux and ZZ goals locally", async ({page}) => {
  test.setTimeout(85_000);
  const blocked = await localOnly(page);
  await page.goto("/solver?example=human-execution-v1");
  await page.getByRole("button",{name:"English",exact:true}).click();
  await page.getByLabel("Time budget").selectOption("extended");
  await page.getByRole("radio",{name:"Facelets",exact:true}).check();
  await page.getByTestId("state-string-input").fill("RUBRUULBBUFURRRRRRUULFFFFFFDDDDDDDDDFUFLLLLLLRLUBBBBBB");
  await page.getByText("Advanced settings",{exact:true}).click();
  await page.getByLabel("Search depth limit").selectOption("deep");
  await page.getByRole("button",{name:/^Search ·/}).click();
  const results = page.getByTestId("substep-results");
  await expect(results.getByRole("table",{name:"Retained candidates"})).toBeVisible({timeout:40_000});
  await results.getByRole("button",{name:"Replay and analyse",exact:true}).first().click();
  await page.getByTestId("next-step-button").click();
  await results.getByRole("combobox",{name:"Direction",exact:true}).selectOption("descending");
  await page.getByRole("button",{name:"日本語",exact:true}).click();
  await expect(page.getByTestId("current-step")).toContainText("1 /");
  await page.getByRole("button",{name:"Cancel search",exact:true}).click({timeout:5_000});
  await expect(page.getByTestId("current-step")).toContainText("1 /");
  await page.getByRole("button",{name:"English",exact:true}).click();
  for (const [id,name] of [["roux-lse","LSE"],["zz-eocross","EOCross"]]) {
    await page.goto(`/solver?example=${id}-v1`);
    await page.getByRole("button",{name:`Search · ${name}`}).click();
    await expect(page.getByTestId("method-proof")).toContainText("Proven shortest",{timeout:35_000});
    await expect(results.getByRole("table",{name:"Retained candidates"})).toBeVisible();
  }
  expect(blocked).toEqual([]);
});

test("verified Y variants retain playback, trace boundaries and segment practice across reload",async ({page,browser},info) => {
  test.setTimeout(75000);
  const blocked = await localOnly(page);
  await page.goto(`/solver?facelets=${fixture}`);
  await page.getByRole("button",{name:"English",exact:true}).click();
  await page.getByRole("button",{name:/^Solve ·/}).click();
  await expect(page.getByTestId("complete-candidate")).toHaveCount(4,{timeout:35000});
  await expect(page.getByTestId("execution-variant")).toHaveCount(0);
  const original = await page.getByTestId("moves-display").innerText();
  await page.getByRole("button",{name:"Generate Y variants"}).click();
  await expect(page.getByTestId("moves-display")).toHaveText(original);
  await expect(page.getByTestId("execution-variant")).toHaveCount(4);
  await page.getByTestId("execution-variant").first().click();
  const selected = page.locator('.execution-table tr[data-selected="true"]');
  await expect(selected).toContainText("UNKNOWN");
  const rotation = page.locator('[data-rotation="true"]').first();
  await rotation.click();
  const global = Number(await rotation.getAttribute("data-global"));
  const notation = (await page.getByTestId("moves-display").innerText()).split(" ");
  const groups = await page.locator("[data-playback-group]").evaluateAll(nodes => nodes.map(node =>
    [...node.querySelectorAll("button")].map(button => [button.textContent, Number(button.dataset.global), Number(button.dataset.local)])));
  let index = 0;
  for (const group of groups) for (const [offset,action] of group.entries()) {
    expect(action).toEqual([notation[index],index+1,offset+1]);
    index++;
  }
  expect(index).toBe(notation.length);
  const state = Cube.fromString(fixture).move(notation.slice(0,global).join(" ")).asString();
  await expect(page.getByTestId("playback-facelets")).toHaveText(state);
  await page.getByLabel("Comparison model").selectOption("stateful");
  await page.locator(".selected-analysis > summary").click();
  await expect(page.locator(".selected-analysis .execution-trace")).toBeVisible();
  await page.getByLabel("Sort complete candidates").selectOption("pareto");
  await expect(page.locator(".execution-table tbody")).toContainText("Front");
  await page.getByLabel("Sort complete candidates").selectOption("preference");
  await page.getByLabel("Turns",{exact:true}).fill("2");
  await page.getByLabel("Complete candidate direction").selectOption("descending");
  await page.getByRole("button",{name:"日本語"}).click();
  await expect(page.getByTestId("playback-facelets")).toHaveText(state);
  await page.getByRole("button",{name:"English",exact:true}).click();
  await page.getByRole("button",{name:"Last",exact:true}).click();
  await expect(page.getByTestId("playback-facelets")).toHaveText(SOLVED_STATE);
  const segment = page.getByTestId("cfop-segment").filter({hasText:/F2L B[LR]/}).filter({has:page.getByText("Save segment")}).first();
  await segment.getByRole("button",{name:"Go to start"}).click();
  await expect(segment.getByText("Continuous",{exact:true})).toBeVisible();
  await expect(segment.getByText("Isolated",{exact:true})).toBeVisible();
  const initial = await page.getByTestId("playback-facelets").innerText();
  const moves = await segment.locator(".all-moves").innerText();
  await segment.getByRole("button",{name:"Play segment"}).click();
  await expect(page.getByTestId("playback-facelets")).toHaveText(Cube.fromString(initial).move(moves).asString(),{timeout:15000});
  await expect(page.getByRole("button",{name:"Play",exact:true})).toBeVisible();
  await segment.getByRole("button",{name:"Save segment"}).click();
  await segment.getByRole("link",{name:"Open in Library"}).click();
  await expect(page.getByRole("heading",{name:/Segment practice/})).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("playback-facelets")).toHaveText(initial);
  await page.getByRole("button",{name:"Last",exact:true}).click();
  await expect(page.getByTestId("playback-facelets")).toHaveText(Cube.fromString(initial).move(moves).asString());
  await page.getByRole("button",{name:"日本語"}).click();
  await expect(page.getByTestId("playback-facelets")).toHaveText(Cube.fromString(initial).move(moves).asString());
  await page.getByRole("button",{name:"English",exact:true}).click();
  await page.getByText("Backup and restore",{exact:true}).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button",{name:"Export local Library backup"}).click();
  const file = info.outputPath("segment.json");
  await (await download).saveAs(file);
  const fresh = await browser.newContext();
  try {
    const restored = await fresh.newPage();
    const remote = await localOnly(restored);
    await restored.goto(new URL("/library",page.url()).href);
    await restored.getByRole("button",{name:"English",exact:true}).click();
    await restored.getByText("Backup and restore",{exact:true}).click();
    await restored.locator('input[type="file"]').setInputFiles(file);
    await expect(restored.getByText(/Added 1; kept 0/)).toBeVisible();
    await restored.goto(page.url());
    await expect(restored.getByTestId("playback-facelets")).toHaveText(initial);
    expect(remote).toEqual([]);
  } finally { await fresh.close(); }
  expect(blocked).toEqual([]);
});

test("54 tokens replay exactly in 3D with reduced motion and switch to a net without CSS 3D", async ({page}) => {
  const blocked = await localOnly(page);
  const tokens = [..."URFDLBMESxyz", ...[..."URFDLB"].map(face => face + "w")]
    .flatMap(base => ["","'","2"].map(suffix => base + suffix));
  await page.emulateMedia({reducedMotion:"reduce"});
  async function compare() {
    await page.goto(`/solver?facelets=${fixture}`);
    await page.getByRole("button",{name:"English",exact:true}).click();
    await page.getByRole("button",{name:"Algorithm Analysis",exact:true}).click();
    await page.getByLabel("Algorithms",{exact:true}).fill(tokens.join(" "));
    await page.getByRole("button",{name:"Compare algorithms",exact:true}).click();
  }
  await compare();
  const buttons = page.locator(".playback-tokens button");
  await expect(buttons).toHaveCount(54);
  const cube = Cube.fromString(fixture);
  const stickers = page.locator(".verified-playback [data-index][data-color]");
  await expect(stickers).toHaveCount(54);
  for (const [index,token] of tokens.entries()) {
    await buttons.nth(index).click();
    cube.move(token[1] === "w" ? token[0].toLowerCase() + token.slice(2) : token);
    await expect(page.getByTestId("playback-facelets")).toHaveText(cube.asString());
    expect(await stickers.evaluateAll(nodes => nodes.map(node => node.getAttribute("data-color")).join(""))).toBe(cube.asString());
  }
  await page.addInitScript(() => {
    const supports = CSS.supports.bind(CSS);
    CSS.supports = (key:string,value?:string) => value === "preserve-3d" ? false
      : value === undefined ? supports(key) : supports(key,value);
  });
  await compare();
  await expect(page.locator(".verified-playback .cube-net i")).toHaveCount(54);
  await page.getByRole("button",{name:"Last",exact:true}).click();
  await expect(page.getByTestId("playback-facelets")).toHaveText(cube.asString());
  expect(blocked).toEqual([]);
});

test("AES-12 vertical Solver and complete coverage policies preserve playback",async({page})=>{
  test.setTimeout(90000);
  const blocked=await localOnly(page);
  await page.goto(`/solver?facelets=${fixture}`);
  await page.getByRole("button",{name:"English",exact:true}).click();
  const title=page.locator('header a[href="/"]').first();
  await expect(title).toHaveText("AES");
  expect(await title.locator("*").count()).toBe(0);
  for(const width of [320,390,768,1024,1440,1920]){
    await page.setViewportSize({width,height:900});
    const input=(await page.locator(".solver-left").boundingBox())!;
    const goal=(await page.locator("form.input-panel").boundingBox())!;
    expect(goal.y).toBeGreaterThanOrEqual(input.y+input.height-1);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  }
  await page.getByRole("button",{name:/^Solve ·/}).click();
  await expect(page.getByTestId("complete-candidate")).toHaveCount(4,{timeout:40000});
  await page.getByRole("button",{name:"Generate Y variants"}).click();
  await page.getByTestId("execution-variant").first().click();
  await page.getByTestId("next-step-button").click();
  const state=await page.getByTestId("playback-facelets").innerText();
  const model=page.getByLabel("Comparison model");
  await model.selectOption("cost");
  await page.getByLabel("Sort complete candidates").selectOption("preference");
  await expect(page.locator(".execution-table tbody tr")).toHaveCount(8);
  await expect(page.locator(".execution-table")).not.toContainText("UNKNOWN");
  await expect(page.locator(".execution-table")).toContainText("Finger Cost");
  await model.selectOption("v2.2");
  await page.getByLabel("Technique policy").selectOption("alternate");
  await expect(page.locator(".execution-table")).toContainText("Drive Events");
  await expect(page.getByTestId("playback-facelets")).toHaveText(state);
  await page.getByRole("button",{name:"Algorithm Analysis",exact:true}).click();
  await page.getByText("Execution Model",{exact:true}).click();
  await model.selectOption("cost");
  await page.getByLabel("Algorithms",{exact:true}).fill("B2 E' S2 Rw Dw x y2 z'\nR U R'");
  await page.getByRole("button",{name:"Compare algorithms"}).click();
  await page.getByLabel("Ranking",{exact:true}).selectOption("preference");
  const table=page.getByRole("table",{name:"Retained candidates"});
  await expect(table).toContainText("Continuity Cost");
  await expect(table).not.toContainText("UNKNOWN");
  expect(blocked).toEqual([]);
});
