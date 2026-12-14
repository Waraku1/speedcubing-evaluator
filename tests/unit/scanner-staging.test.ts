import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SCANNER_MODEL_V1 } from "../../src/lib/release/scannerAsset";

const root = fileURLToPath(new URL("../../", import.meta.url));

function runStaging(...args: string[]) {
  return spawnSync(process.execPath, ["--import", "tsx", "scripts/stage-scanner-model.ts", ...args], {
    cwd: root, encoding: "utf8", timeout: 10_000,
  });
}

describe("Scanner model staging CLI", () => {
  it("requires exactly one explicit local file even when historical Git objects are present", () => {
    for (const args of [[], ["first.onnx", "second.onnx"]]) {
      const result = runStaging(...args);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("Usage: pnpm scanner:stage <lawfully-obtained-local-model-file>");
    }
  });

  it("rejects wrong-sized and wrong-digest files before staging", () => {
    const dir = mkdtempSync(join(tmpdir(), "aes-model-staging-"));
    try {
      const file = join(dir, "input.onnx");
      for (const size of [1, SCANNER_MODEL_V1.bytes]) {
        writeFileSync(file, Buffer.alloc(size));
        const result = runStaging(file);
        expect(result.status).toBe(1);
        expect(result.stderr).toContain("does not match the pinned size and SHA-256");
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
