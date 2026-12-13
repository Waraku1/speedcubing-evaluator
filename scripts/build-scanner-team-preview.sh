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
# Vercel checkouts may be shallow. Retrieve only the existing pinned revision.
if ! git cat-file -e "${revision}:${model_path}" 2>/dev/null; then
  git fetch --no-tags --depth=1 origin "${revision}"
fi
pnpm scanner:stage
export AES_SCANNER_DISTRIBUTION=1
unset AES_SERVER_COMPUTATION
pnpm build
