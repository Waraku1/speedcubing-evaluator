import { expect, test, type Page, type TestInfo } from "@playwright/test";
import Cube from "cubejs";
import { parseExecutionAlgorithm, toCubeJsMove } from "@/lib/cube/executionNotation";
import { isAlignedCrossSolved } from "@/lib/cfop-solver/detection";
import { SOLVED_STATE } from "@/lib/cube/moves";

const widths = [[1440,900], [1280,800], [1024,768], [768,1024], [390,844], [320,800]];
const en = (page: Page) => page.getByRole("button", {name: "English", exact: true});
const ja = (page: Page) => page.getByRole("button", {name: "日本語", exact: true});

async function snapshot(page: Page, info: TestInfo, name: string, target?: string) {
  if (target) await page.locator(target).first().scrollIntoViewIfNeeded();
  await page.screenshot({path: info.outputPath(name + ".png"), animations: "disabled"});
}

async function editorBounds(page: Page) {
  return page.getByTestId("cube-net-editor").evaluate(net => {
    const panel = net.closest(".input-panel")!;
    const field = net.parentElement!.querySelector("fieldset")!;
    const editor = net.parentElement!;
    const controls = [...editor.querySelectorAll("button, label")].map(el => el.getBoundingClientRect()).filter(rect => rect.width && rect.height);
    const edges = panel.getBoundingClientRect();
    return {
      panel: Math.round(edges.width), palette: Math.round(field.getBoundingClientRect().width),
      net: Math.round(net.getBoundingClientRect().width),
      overflow: Math.max(0, Math.max(...controls.map(rect => rect.right - edges.right), ...controls.map(rect => edges.left - rect.left))),
      document: document.documentElement.scrollWidth,
    };
  });
}

async function loadInput(page: Page, notation: string) {
  const input = new Cube().move(notation).asString();
  await page.getByRole("radio",{name:"Facelets",exact:true}).check();
  await page.getByTestId("state-string-input").fill(input);
  return input;
}

test("switches languages in all routes and keeps the editor inside its panel", async ({ page }, info) => {
  test.setTimeout(85_000);
  const routes = [
    ["/", "Beyond the shortest solution."], ["/solver", "CFOP Solver"], ["/detect", "Scanner"],
    ["/library", "Algorithm Library"], ["/saved", "Sign in to view saved analyses"],
    ["/logs", "Sign in to view saved procedures"], ["/research", "Beyond the shortest solution"],
    ["/research/benchmarks", "Benchmark results"], ["/demo", /Find, compare.*replay candidates/], ["/help", "Product guide"],
  ] as const;
  for (const [path, title] of routes) {
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("lang","ja");
    const initial = await page.evaluate(() => performance.timeOrigin);
    await en(page).click();
    await expect(page.locator("html")).toHaveAttribute("lang","en");
    await expect(page.getByRole("heading",{name:title,exact:typeof title === "string"})).toBeVisible();
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(initial);
    await ja(page).click();
    await expect(page.locator("html")).toHaveAttribute("lang","ja");
  }
  await page.setViewportSize({width:1440,height:900});
  await page.goto("/");
  await snapshot(page, info, "home");
  await en(page).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang","en");
  await page.goto("/solver");
  await snapshot(page, info, "solver-input");
  await page.getByRole("radio",{name:"Sticker editor"}).check();
  const bounds = [];
  for (const [width,height] of widths) {
    await page.setViewportSize({ width,height });
    for (const language of ["en", "ja"] as const) {
      await (language === "en" ? en(page) : ja(page)).click();
      const measurements = await editorBounds(page);
      expect(measurements.overflow).toBeLessThan(1);
      expect(measurements.document).toBeLessThanOrEqual(width);
      bounds.push({width,language,...measurements});
    }
    if (width === 390 || width === 1440) await snapshot(page, info, `editor-${width}`, "[data-testid=cube-net-editor]");
  }
  await page.setViewportSize({width:1440,height:900});
  await en(page).click();
  await page.getByRole("button",{name:"Edit full net"}).click();
  await expect(page.locator("[data-sticker-editable=true]:visible")).toHaveCount(48);
  expect((await editorBounds(page)).overflow).toBeLessThan(1);
  await snapshot(page, info, "editor-full-net", "[data-testid=cube-net-editor]");
  await page.getByRole("button",{name:"Edit one face"}).click();
  await page.setViewportSize({width:320,height:800});
  await ja(page).click();
  await page.getByRole("button",{name:"U 白"}).click();
  const first = page.locator("[data-sticker-index='0']");
  await expect(first).toBeFocused();
  await first.press("?");
  await expect(first).toHaveAttribute("data-token","N");
  await en(page).click();
  await expect(first).toHaveAttribute("data-token","N");
  await first.press("U");
  await expect(first).toHaveAttribute("data-token","U");
  await expect(page.getByTestId("goal-readiness")).toHaveText("Input validated");
  await page.getByRole("button",{name:"Open help for this page"}).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("button",{name:"Close",exact:true})).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button",{name:"Open help for this page"})).toBeFocused();
  await expect(page.getByRole("dialog")).toBeHidden();
  await info.attach("editor-boxes",{body:JSON.stringify(bounds,null,2),contentType:"application/json"});
  console.log("Editor bounds:", JSON.stringify(bounds));
});

test("retains search and playback state across language, help and candidate changes", async ({ page }, info) => {
  test.setTimeout(90_000);
  await page.setViewportSize({width:1440,height:900});
  await page.goto("/solver?example=human-execution-v1");
  await en(page).click();
  await expect(page.getByTestId("loaded-example")).toContainText("Human execution");
  let workerCount = 0;
  page.on("worker", () => workerCount++);
  const search = page.getByRole("button",{name:/^Search ·/});
  await search.click();
  await expect(search).toBeDisabled();
  await ja(page).click();
  await page.getByRole("button",{name:"この画面のヘルプを開く"}).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await snapshot(page, info, "help");
  await page.getByRole("dialog").getByRole("button",{name:"閉じる",exact:true}).click();
  await en(page).click();
  await expect(page.getByRole("button",{name:/^Search ·/})).toBeEnabled({timeout:15_000});
  expect(workerCount).toBe(1);
  await expect(page.getByRole("table",{name:"Retained candidates"})).toBeVisible();

  await page.goto("/solver");
  const initial = await loadInput(page, "R U2 F2 U' F L2 F' R U2");
  const solve = page.getByRole("button",{name:/^Solve ·/});
  await solve.click();
  const candidates = page.getByTestId("complete-candidate");
  await expect(candidates.nth(1)).toBeVisible({timeout:40_000});
  await expect(solve).toBeEnabled({timeout:40_000});
  const total = await candidates.count();
  expect(total).toBeLessThanOrEqual(4);
  await expect(candidates.first()).toHaveAttribute("aria-pressed","true");
  await snapshot(page, info, "complete-candidates", "[data-testid=complete-candidate]");
  const firstAlgorithm = (await page.getByTestId("moves-display").innerText()).trim();
  for (let i = 0; i < total; i++) {
    await candidates.nth(i).click();
    const algorithm = (await page.getByTestId("moves-display").innerText()).trim();
    expect(Cube.fromString(initial).move(algorithm).asString()).toBe(SOLVED_STATE);
    const segments = await page.getByTestId("cfop-segment").evaluateAll(nodes => nodes.map(el => [el.getAttribute("data-start"), el.getAttribute("data-end")].map(Number)));
    let cursor = 0;
    for (const [start,end] of segments) { expect(start).toBe(cursor); cursor = end; }
    expect(cursor).toBe(algorithm.split(" ").length);
  }
  await candidates.first().click();
  const playable = page.getByTestId("cfop-segment").filter({has:page.getByRole("button",{name:"Play segment"})});
  await snapshot(page, info, "timeline", ".cfop-segments");
  const detail = page.getByTestId("cfop-segment").locator("details summary").first();
  await detail.click();
  await snapshot(page, info, "case-detail", ".cfop-segments details[open]");
  await detail.click();
  const firstSegment = playable.first();
  await firstSegment.getByRole("button",{name:"Go to start"}).click();
  await expect(page.getByTestId("playback-facelets")).toHaveText(initial);
  const playback = page.locator(".verified-playback");
  await playback.getByLabel("Speed").selectOption("0.25");
  const cube = page.getByTestId("spatial-cube");
  const rendering = await playback.getByRole("button",{name:"3D",exact:true}).evaluate(button =>
    new Promise<{ elapsedMs: number; resources: { file: string | undefined; transferred: number; decoded: number }[] }>((resolve, reject) => {
      const parent = button.closest(".verified-playback")!;
      const start = performance.now();
      const timeout = window.setTimeout(() => { observer.disconnect(); reject(new Error("3D render timed out")); }, 5000);
      const observer = new MutationObserver(() => {
        if (parent.querySelectorAll("[data-color]").length !== 54) return;
        window.clearTimeout(timeout);
        observer.disconnect();
        requestAnimationFrame(() => resolve({
          elapsedMs: Math.round(performance.now() - start),
          resources: (performance.getEntriesByType("resource") as PerformanceResourceTiming[])
            .filter(row => row.startTime > start && row.name.endsWith(".js"))
            .map(row => ({ file: new URL(row.name).pathname.split("/").at(-1), transferred: row.transferSize, decoded: row.decodedBodySize })),
        }));
      });
      observer.observe(parent, { childList: true, subtree: true });
      (button as HTMLButtonElement).click();
    }));
  await expect(cube.locator("[data-color]")).toHaveCount(54);
  console.log("First 3D render:", JSON.stringify(rendering));
  expect(await cube.locator("[data-color]").evaluateAll(nodes => nodes.map(node=>node.getAttribute("data-color")).join(""))).toBe(initial);
  await cube.locator("..").focus();
  await page.keyboard.press("ArrowRight");
  const orbit = await cube.getAttribute("style");
  await playback.getByRole("button",{name:"Play",exact:true}).click();
  await ja(page).click();
  await expect(cube).toHaveAttribute("style",orbit!);
  await expect(playback.getByRole("button",{name:"一時停止"})).toBeVisible();
  await playback.getByRole("button",{name:"一時停止"}).click();
  await en(page).click();
  await snapshot(page, info, "playback-3d", ".spatial-viewport");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await playback.getByLabel("Speed").selectOption("2");
  await playback.getByRole("button",{name:"Play",exact:true}).click();
  await expect.poll(() => playback.getByRole("slider").inputValue()).not.toBe("0");
  await expect(cube.locator(".spatial-layer")).toHaveCount(0);
  await playback.getByRole("button",{name:"Pause",exact:true}).click();
  const position = Number(await playback.getByRole("slider").inputValue());
  const boundaryState = Cube.fromString(initial).move(firstAlgorithm.split(" ").slice(0,position).join(" ")).asString();
  expect(await cube.locator("[data-color]").evaluateAll(nodes => nodes.map(node=>node.getAttribute("data-color")).join(""))).toBe(boundaryState);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await playback.getByRole("button",{name:"Last",exact:true}).click();
  await expect(page.getByTestId("playback-facelets")).toHaveText(SOLVED_STATE);
  await playback.getByRole("button",{name:"2D",exact:true}).click();
  await expect(cube).toHaveCount(0);
  await expect(playback.getByRole("img")).toBeVisible();

  await playback.getByRole("button",{name:"First",exact:true}).click();
  await playback.getByLabel("Speed").selectOption("0.25");
  await playback.getByRole("button",{name:"Play",exact:true}).click();
  await candidates.nth(1).click();
  await expect(page.getByTestId("moves-display")).not.toHaveText(firstAlgorithm);
  await expect(page.getByTestId("playback-facelets")).toHaveText(initial);
  await page.waitForTimeout(1900);
  await expect(page.getByTestId("playback-facelets")).toHaveText(initial);

  await page.goto("/solver?example=roux-lse-v1");
  await page.getByRole("button",{name:"Search · LSE"}).click();
  const lse = page.getByTestId("substep-results").getByRole("row").filter({has:page.getByText("M2 U' M'",{exact:true})});
  await lse.getByRole("button",{name:"Replay and analyse"}).click();
  const selected = page.locator("#selected-candidate");
  await selected.getByRole("button",{name:"3D",exact:true}).click();
  await expect(selected.getByText("FRDBLU",{exact:true})).toBeVisible();
  await selected.getByRole("slider").focus();
  await page.keyboard.press("End");
  await expect(selected.getByText("URFDLB",{exact:true})).toBeVisible();
  await selected.getByRole("button",{name:"Save algorithm"}).click();
  await selected.getByRole("link",{name:"Open in Library"}).click();
  await expect(page.getByRole("heading",{name:"Algorithm Library"})).toBeVisible();
  const saved = page.locator("section[aria-labelledby=algorithm-title]");
  await saved.getByRole("button",{name:"Start practice"}).click();
  await en(page).click();
  await ja(page).click();
  await en(page).click();
  const practice = page.getByRole("region",{name:"Practice algorithm"});
  await practice.getByRole("button",{name:"Practice untimed"}).click();
  await practice.getByRole("button",{name:"Record success"}).click();
  await practice.getByRole("button",{name:"Reveal algorithm"}).click();
  await expect(practice.getByText("Success recorded",{exact:false})).toBeVisible();
  await practice.getByRole("button",{name:"3D",exact:true}).click();
  await expect(practice.getByTestId("spatial-cube").locator("[data-color]")).toHaveCount(54);

  await page.goto("/solver");
  const extendedInput = await loadInput(page, "R U R'");
  await page.getByRole("radio",{name:/F2L single slot/}).check();
  await page.getByText("Advanced settings",{exact:true}).click();
  await page.getByRole("checkbox",{name:"Include Wide Moves"}).check();
  await page.getByRole("checkbox",{name:"Include Cube Rotations"}).check();
  await page.getByRole("button",{name:/^Search ·/}).click();
  const archive = page.getByTestId("substep-results");
  for (const pattern of [/\b[URLFDB]w(?:'|2)?(?=\s|$)/, /\b[xyz](?:'|2)?(?=\s|$)/]) {
    const row = archive.getByRole("row").filter({ has: page.locator("code").filter({hasText:pattern}) }).first();
    const notation = await row.getByRole("rowheader").locator("code").innerText();
    await row.getByRole("button",{name:"Replay and analyse"}).click();
    await expect(selected.locator(".verified-playback")).toHaveCount(1);
    await expect(selected.getByTestId("playback-facelets")).toHaveText(extendedInput);
    await selected.getByRole("button",{name:"3D",exact:true}).click();
    await selected.getByRole("button",{name:"Last",exact:true}).click();
    const expected = Cube.fromString(extendedInput).move(parseExecutionAlgorithm(notation).map(toCubeJsMove).join(" ")).asString();
    await expect(selected.getByTestId("playback-facelets")).toHaveText(expected);
    await expect(selected.getByTestId("spatial-cube").locator("[data-color]")).toHaveCount(54);
  }

  await page.goto("/solver");
  const partialState = await loadInput(page, "R U2 F2 U' F L2 F' R U2");
  await page.getByRole("radio",{name:"Partial solve",exact:true}).check();
  await page.getByRole("button",{name:/^Solve ·/}).click();
  const partialNotation = (await page.getByTestId("moves-display").innerText()).trim();
  const partialGoal = Cube.fromString(partialState).move(partialNotation).asString();
  expect(isAlignedCrossSolved(partialGoal).solved).toBe(true);
  expect(partialGoal).not.toBe(SOLVED_STATE);
  await page.getByRole("button",{name:"Last",exact:true}).click();
  await expect(page.getByTestId("playback-facelets")).toHaveText(partialGoal);

  await page.addInitScript(() => {
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function(message, ...options: unknown[]) {
      if (message?.request?.kind !== "alternatives") {
        return Reflect.apply(post, this, [message, ...options]);
      }
      queueMicrotask(() => this.dispatchEvent(new MessageEvent("message", {
        data: {id: message.id, error: {code: "CFOP_UNAVAILABLE", message: "Test worker failure"}},
      })));
    };
  });
  let computationRequests = 0;
  await page.route(url => /^\/api\/cfop(?:\/alternatives)?$/.test(url.pathname), route => {
    computationRequests++;
    return route.abort();
  });
  await page.goto("/solver");
  await loadInput(page, "R U2 F2 U' F L2 F' R U2");
  await solve.click();
  await expect(page.getByText("Local alternative generation was unavailable. The single local solution is shown.")).toBeVisible({timeout:40_000});
  await expect(page.getByTestId("complete-candidate")).toHaveCount(1);
  expect(computationRequests).toBe(0);
});
