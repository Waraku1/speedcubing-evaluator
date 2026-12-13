#!/usr/bin/env bash
set -euo pipefail

# Dedicated internal review build; never enable bundled distribution on main
# or a production/custom environment. Keep this branch out of release merges.
if [[ "${VERCEL_ENV:-}" != "preview" || "${VERCEL_GIT_COMMIT_REF:-}" != "preview/aes-scanner-team-only" ]]; then
  echo "Refusing the internal Scanner build outside its exact Preview branch." >&2
  exit 1
fi

revision=844233fa1b890c0dc5b80eb2079a9e816b06c565
model_path=public/models/cube_pose.284726d2638cc8ba.onnx
# Vercel may omit origin or the historical Git objects.
# Download only the already-existing exact historical artifact into a temp file.
# The stage script and Next config independently enforce pinned size and SHA-256.
if git cat-file -e "${revision}:${model_path}" 2>/dev/null; then
  pnpm scanner:stage
else
  model_tmp="$(mktemp)"
  trap 'rm -f "$model_tmp"' EXIT
  curl --fail --silent --show-error --location --retry 2 --max-time 120 \
    --output "$model_tmp" \
    "https://raw.githubusercontent.com/Waraku1/speedcubing-evaluator/${revision}/${model_path}"
  pnpm scanner:stage "$model_tmp"
fi
export AES_SCANNER_DISTRIBUTION=1
unset AES_SERVER_COMPUTATION
pnpm build
