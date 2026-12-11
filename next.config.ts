import { execFileSync } from "node:child_process";
import type { NextConfig } from "next";

function sourceCommit() {
  const supplied = process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GIT_COMMIT_SHA;
  if (supplied && /^[a-f0-9]{40}$/i.test(supplied)) return supplied;
  try { return execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); }
  catch { return ""; }
}

const nextConfig: NextConfig = {
  /* config options here */
  env: { NEXT_PUBLIC_AES_BUILD_COMMIT: sourceCommit() },
  reactCompiler: false,
  serverExternalPackages: ["cubejs"],
};

export default nextConfig;
