import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";
import { SCANNER_MODEL_V1 } from "./src/lib/release/scannerAsset";
import { verifyScannerModel } from "./src/lib/release/scannerAssetVerification";

function scannerRelease() {
  const enabled = process.env.AES_SCANNER_DISTRIBUTION === "1";
  // SR-02: do not distribute the historical model in Production until its
  // Corresponding Source and release evidence have been closed in a reviewed change.
  if (enabled && process.env.VERCEL_ENV === "production") {
    throw new Error("SR-02 model Corresponding Source review is pending; public Scanner bundling is blocked.");
  }
  const publicDir = join(process.cwd(), "public");
  const models = readdirSync(publicDir, {recursive: true, encoding: "utf8"})
    .map(path => path.replaceAll("\\", "/"))
    .filter(path => /\.onnx(?:[._-]|$)/i.test(path));
  const expected = SCANNER_MODEL_V1.url.slice(1);
  if (models.some(path => !enabled || path !== expected)) {
    throw new Error("Public ONNX files are excluded unless an approved Scanner build stages only its pinned model.");
  }
  if (enabled) {
    if (!models.includes(expected)) {
      throw new Error("The pinned Scanner model is missing. Stage it with pnpm scanner:stage.");
    }
    verifyScannerModel(readFileSync(join(publicDir, expected)));
  }
  return enabled ? "1" : "0";
}

function sourceCommit() {
  const supplied = process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GIT_COMMIT_SHA;
  if (supplied && /^[a-f0-9]{40}$/i.test(supplied)) return supplied;
  try { return execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); }
  catch { return ""; }
}

const nextConfig: NextConfig = {
  /* config options here */
  env: {
    NEXT_PUBLIC_AES_BUILD_COMMIT: sourceCommit(),
    NEXT_PUBLIC_AES_SCANNER_ENABLED: scannerRelease(),
    NEXT_PUBLIC_AES_SCANNER_LOCAL_MODEL: process.env.AES_SCANNER_LOCAL_MODEL === "0" ? "0" : "1",
  },
  reactCompiler: false,
  serverExternalPackages: ["cubejs"],
};

export default nextConfig;
