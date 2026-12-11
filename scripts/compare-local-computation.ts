/** Run against a freshly started production build. Uses two fixed, non-account fixtures. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { availableParallelism, cpus, release, totalmem } from "node:os";
import Cube from "cubejs";
import { chromium, type Page } from "@playwright/test";
import { applyMoves, SOLVED_STATE, type Move } from "../src/lib/cube/moves";
import { createScannerDraftHandoffV1, SCANNER_DRAFT_HANDOFF_STORAGE_KEY_V1, serializeScannerDraftHandoffV1 } from "../src/lib/ui/scannerDraftHandoffV1";
import type { CubeDraftTokenV1 } from "../src/lib/ui/cubeDraftV1";
import { serializeCFOPAlternativesRequestV1 } from "../src/lib/ui/cfopAlternativesCube";
import { serializeEvaluateRequestV1 } from "../src/lib/ui/evaluateCube";

const apiOrigin = process.argv[2] ?? "http://127.0.0.1:3000";
const baselineOrigin = process.argv[3] ?? "http://127.0.0.1:3001";
const serverPid = process.argv[4];
const chromePath = process.argv[5];
const localHosts = new Set(["127.0.0.1", "localhost", "[::1]"]);
assert([apiOrigin,baselineOrigin].every(origin => localHosts.has(new URL(origin).hostname)),
  "Run this comparison against isolated local servers.");
const source = execFileSync("git", ["rev-parse", "HEAD"], {encoding:"utf8"}).trim();
const fixtures = ["R U2 F2 U' F L2 F' R U2", "F2 U' L' D B2 U R2"];
const round = (n: number) => Math.round(n * 100) / 100;
type Job = "CFOP" | "Evaluate";
type WorkerMetric = {
  firstMs: number | null; totalMs: number; initializationMs?: number;
  moves: Move[][]; stateId: string; cacheHit?: boolean; build?: string;
};
type FixtureInstrumentation = {
  events: WorkerMetric[]; gaps: number[]; errors: string[]; beforeHeap?: number;
};

declare global { interface Window { localComparison: FixtureInstrumentation } }

function serverRss() {
  return serverPid && /^\d+$/.test(serverPid)
    ? Number(execFileSync("ps", ["-o", "rss=", "-p", serverPid], {encoding:"utf8"}).trim()) * 1024 : undefined;
}

function installInstrumentation() {
  const instruments: FixtureInstrumentation = window.localComparison = {events:[], gaps:[], errors:[]};
  window.Worker = new Proxy(window.Worker, {
    construct(Worker, args: [string | URL, WorkerOptions?]) {
      const worker = new Worker(...args);
      let started = 0, first: number | null = null;
      const dispatch = worker.postMessage.bind(worker);
      worker.postMessage = (payload, ...rest: unknown[]) => {
        started = performance.now();
        first = null;
        Reflect.apply(dispatch, worker, [payload,...rest]);
      };
      worker.addEventListener("error", event => instruments.errors.push(event.message));
      worker.addEventListener("message", ({data}) => {
        if ("error" in data) instruments.errors.push(JSON.stringify(data.error));
        if ("progress" in data && first === null) first = performance.now() - started;
        if (!("result" in data)) return;
        const result = data.result;
        const artifact = result.result;
        const totalMs = performance.now() - started;
        instruments.events.push({
          firstMs: first ?? totalMs, totalMs, initializationMs: data.metrics?.initializationMs,
          moves: artifact ? [artifact.solution.moves] : result.alternatives.map((item: {solution:{moves:Move[]}}) => item.solution.moves),
          stateId: artifact ? artifact.cubeState.stateId : result.input.stateId,
          cacheHit: artifact?.solution.solver.cacheHit, build: artifact?.build.commit,
        });
      });
      return worker;
    },
  });
  let last = 0;
  const sampler = {
    frame(now: number) {
      if (last) instruments.gaps.push(now-last);
      last = now;
      requestAnimationFrame(sampler.frame);
    },
  };
  requestAnimationFrame(sampler.frame);
}

async function browserRuns(job: Job, facelets: string, page: Page) {
  page.setDefaultTimeout(30_000);
  page.on("pageerror", cause => console.error("Browser instrumentation or app error:", cause.message));
  await page.addInitScript(installInstrumentation);
  if (job === "Evaluate") {
    const handoff = serializeScannerDraftHandoffV1(createScannerDraftHandoffV1([...facelets] as CubeDraftTokenV1[]));
    await page.addInitScript(({key,handoff}) => {
      if (!sessionStorage.getItem("aes-comparison-seeded")) {
        sessionStorage.setItem(key,handoff);
        sessionStorage.setItem("aes-comparison-seeded","1");
      }
    }, {key:SCANNER_DRAFT_HANDOFF_STORAGE_KEY_V1,handoff});
  }
  const requests: string[] = [];
  page.on("request", request => { if (new URL(request.url()).pathname.startsWith("/api/")) requests.push(request.url()); });
  await page.route(url => /^\/api\/(evaluate|cfop|saved-analyses|procedure-logs)(?:\/|$)/.test(url.pathname), route => route.abort());
  await page.goto(job === "CFOP" ? `${apiOrigin}/solver?facelets=${facelets}` : apiOrigin);
  await page.getByRole("button", {name:"English", exact:true}).click();
  const button = page.getByRole("button",{name:job === "CFOP" ? /^Solve ·/ : "Run evaluation"});
  if (job === "CFOP") await page.getByTestId("state-string-input").waitFor();
  await button.waitFor();
  const observations = [];
  for (const ordinal of [0,1]) {
    await page.evaluate(() => {
      const row = window.localComparison;
      row.gaps.length = 0;
      row.beforeHeap = (performance as Performance & {memory?: {usedJSHeapSize:number}}).memory?.usedJSHeapSize;
    });
    const started = performance.now();
    await button.click();
    try {
      await page.waitForFunction(n => window.localComparison.events.length > n || window.localComparison.errors.length > 0, ordinal);
      const errors = await page.evaluate(() => window.localComparison.errors);
      assert.deepEqual(errors, []);
    } catch (cause) {
      const visibleStatus = await page.getByRole("status").allTextContents();
      throw new Error(`${job}, run ${ordinal + 1}: ${visibleStatus.join(" | ")}`, {cause});
    }
    const evidence = await page.evaluate(n => {
      const row = window.localComparison;
      const memory = (performance as Performance & {memory?: {usedJSHeapSize:number}}).memory;
      return {...row.events[n], gapMs: Math.max(0,...row.gaps), mainHeapBeforeBytes: row.beforeHeap, mainHeapAfterBytes: memory?.usedJSHeapSize};
    }, ordinal);
    assert(evidence.moves.every(path => applyMoves(facelets,path) === SOLVED_STATE));
    if (job === "Evaluate") assert.equal(evidence.build, source);
    observations.push({...evidence, firstMs:round(evidence.firstMs ?? 0), totalMs:round(evidence.totalMs),
      observationMs:round(performance.now()-started), gapMs:round(evidence.gapMs)});
    await button.click({trial: true});
  }
  assert.equal(requests.length, 0, requests.join("\n"));
  return {observations, apiRequests:requests.length};
}

async function serverRun(job: Job, facelets: string) {
  const path = job === "CFOP" ? "/api/cfop/alternatives" : "/api/evaluate";
  const request = job === "CFOP" ? serializeCFOPAlternativesRequestV1(facelets,4) : serializeEvaluateRequestV1(facelets);
  const before = serverRss();
  const started = performance.now();
  const response = await fetch(baselineOrigin+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(request)});
  const payload = await response.json();
  const elapsed = performance.now() - started;
  assert(response.ok,JSON.stringify(payload));
  const moves: Move[][] = job === "CFOP" ? payload.alternatives.map((row: {solution:{moves:Move[]}}) => row.solution.moves) : [payload.result.solution.moves];
  assert(moves.every(path => applyMoves(facelets,path) === SOLVED_STATE));
  return {firstMs:round(elapsed),totalMs:round(elapsed),engineMs:job === "CFOP" ? payload.timings.durationMs : payload.result.timings.solverDurationMs,
    cacheHit:payload.result?.solution.solver.cacheHit, stateId:payload.input?.stateId ?? payload.result.cubeState.stateId, moves,
    serverRssBeforeBytes:before,serverRssAfterBytes:serverRss(),apiRequests:1};
}

async function main() {
  const browser = await chromium.launch({executablePath:chromePath});
  try {
    const cases = [];
    for (const [index,scramble] of fixtures.entries()) {
      const facelets = new Cube().move(scramble).asString();
      for (const job of ["CFOP","Evaluate"] as const) {
        console.error(`Fixture ${index + 1}, ${job}`);
        const server = [await serverRun(job,facelets),await serverRun(job,facelets)];
        const context = await browser.newContext();
        let local;
        try { local = await browserRuns(job,facelets,await context.newPage()); }
        finally { await context.close(); }
        for (const [iteration,result] of local.observations.entries()) {
          assert.deepEqual(result.moves, server[iteration].moves);
          assert.equal(result.stateId,server[iteration].stateId);
        }
        cases.push({fixture:index+1,scramble,job,server,local});
      }
    }
    const separateNodeCubeInitMs = Number(execFileSync(process.execPath, ["-e",
      'const Cube=require("cubejs"); const start=performance.now(); Cube.initSolver(); console.log(performance.now()-start);'],
      {encoding:"utf8"}).trim());
    console.log(JSON.stringify({source,baseline:"83ee6704c9623b57c8d5f60b0f184c3cf71e4cc4",node:process.version,
      platform:process.platform,arch:process.arch,kernel:release(),cpu:cpus()[0]?.model,logicalCPUs:availableParallelism(),
      memoryBytes:totalmem(),browser:browser.version(),separateNodeCubeInitMs:round(separateNodeCubeInitMs),cases},null,2));
  } finally { await browser.close(); }
}
void main().catch(cause => { console.error(cause); process.exitCode = 1; });
