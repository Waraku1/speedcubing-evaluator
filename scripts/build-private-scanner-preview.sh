#!/usr/bin/env bash
set -euo pipefail
if [[ "${VERCEL_ENV:-}" != preview || "${VERCEL_GIT_COMMIT_REF:-}" != release/aes-v1-private-acceptance ]]; then
  echo "Refusing non-preview or unexpected-branch model staging" >&2; exit 1
fi
if [[ $# != 1 || "$1" != https://* ]]; then
  echo "Require an explicitly supplied authorized HTTPS model source" >&2; exit 1
fi
tmp="$(mktemp)"
trap 'rm -f "$tmp"' EXIT
curl --fail --silent --show-error --location --max-time 60 "$1" -o "$tmp"
pnpm scanner:stage "$tmp"
AES_SCANNER_PRIVATE_ACCEPTANCE=1 AES_SCANNER_DISTRIBUTION=1 pnpm build
