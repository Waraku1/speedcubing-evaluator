# AES-09C release candidate

The integration starts at `d73111ce1df565c9ff7702ea06a321e13c303afe`, with AES-09L and AES-08S as its two feature inputs. The Vercel deployment opt-out for the integration branch remains in place.

This record describes the AES-09C build. AES-10 documents the subsequent owner authorization and AGPL publication requirements. [AES-10 Scanner distribution](../../scanner-distribution.md)

## Public build policy

Leave `AES_SERVER_COMPUTATION` and `AES_SCANNER_DISTRIBUTION` unset for the public local-first build. Evaluate, Solver and the Library run browser computation and personal storage locally. Manual entry is available from the Scanner's legacy URL. Public research page routes return HTTP 404. The guided demo stays available from Evaluate and Help.

An installation that explicitly sets `AES_SERVER_COMPUTATION=1` at runtime restores the existing Evaluate and CFOP compatibility contracts. Evaluate shows an opt-in before submitting the cube to the server. The default blocks `POST /api/evaluate`, `POST /api/cfop` and `POST /api/cfop/alternatives` before request parsing and before solver work. Each returns HTTP 503 with the V1 request ID and error envelope. The error has code `SERVER_COMPUTATION_DISABLED`, stage `REQUEST` and `retryable: false`. Authenticated creation at `POST /api/saved-analyses` returns the same code and status in its V1 saved-analysis envelope, before storage or solving. Guest access to that endpoint still returns HTTP 401.

The Next.js application and NextAuth session endpoints require a host. GitHub OAuth remains the only configured provider. Neon-backed cloud reads, deletion and explicit browser copies remain available to the authenticated owner. Procedure creation still independently replays the submitted solution and persists the procedure on explicit request. The browser Library uses IndexedDB and portable JSON backups. Existing account records, local histories and exports have separate lifecycles. The bilingual notices are available at `/privacy` and `/licenses`.

## Distribution inventory

| Asset | Public build |
| --- | --- |
| AES application files, 2D editor and 3D playback | Included. The cube visuals use the existing programmatic renderer. |
| `public/cube_image.png` | Excluded. Its previous blob remains in Git history. |
| `cube_pose.284726d2638cc8ba.onnx` | Excluded from source at the release tip, public assets and production build output. The original blob remains at the integration baseline. |
| Scanner source | Retained for builds that explicitly include the pinned model. The default route renders the manual entry message. |
| Software notices | Dependency notices are shipped under `/third-party-notices`, including the notices for the optional Scanner runtime. Root LICENSE says MIT and package metadata says ISC. Both records remain pending owner confirmation. |
| Frozen AES-07B evidence | Preserved in the repository. The public research presentation and benchmark pages have been removed. |

The previously completed intellectual-property audit and asset inventory were unavailable in the task attachments, shared workspace and available repository/PR material. This inventory records the assets checked in this integration. It does not establish provenance or clearance.

Before distributing a Scanner-enabled artifact, confirm the model's authorship and source, training data and upstream model rights, applicable AGPL obligations and required notices or corresponding source. Record the authorized model hash and distribution scope. Stage the pinned binary at the manifest URL in `public/models` only in an approved build workspace. The approved artifact must match the pinned size and SHA-256 in `src/lib/release/scannerAsset.ts`. Then set `AES_SCANNER_DISTRIBUTION=1` at build and application startup. The default build refuses a staged public ONNX file. Scanner builds refuse unexpected public ONNX files or a mismatch. The current implementation keeps the 45-second startup limit.

The research archive exporter remains on PR #26 at `3baddd5f1304661d3e515e65b9b3eef6fa2097b4`. See [reproduction instructions](https://github.com/Waraku1/speedcubing-evaluator/blob/3baddd5f1304661d3e515e65b9b3eef6fa2097b4/docs/aes-09ab-auth-research-archive.md) and [the exporter](https://github.com/Waraku1/speedcubing-evaluator/blob/3baddd5f1304661d3e515e65b9b3eef6fa2097b4/scripts/aes_export_research.py). The 900-search benchmark was not rerun.

## Verification

The production builds use Chromium 156.0.8078.79, Node.js 24.22.3 and Next.js Webpack on the Cloud Linux host. They use only local test data. The public and private Scanner-enabled builds use source `21e275197ab99d6aa9d31b867f65e5b948a0aa1b`. The latter served the original pinned binary on localhost for verification. It was never published.

| Viewport | Header bottom before → after | Input heading top before → after | Cube editor top before → after | Screenshots |
| --- | ---: | ---: | ---: | --- |
| Desktop 1440 × 900 | 69 → 69 px | 696 → 209 px | 1012 → 525 px | [Before](before-desktop.png) · [After](after-desktop.png) |
| Mobile 390 × 844 | 151 → 107 px | 1019 → 281 px | 1467 → 730 px | [Before](before-mobile.png) · [After](after-mobile.png) |

Screenshots use the English Evaluate home page at initial scroll position. The before captures use the exact integration baseline. Measurements are CSS pixels from the top of the viewport. Document width matched the viewport in all captures. The automation also checked the Solver editor in both languages from 320 to 1440 px. Physical mobile, physical Mac and screen-reader verification were outside this run.

The private Scanner-enabled build passed all four original loading and timeout navigation cases. Extended assertions recorded one track stop, one worker termination, zero queued disposal messages, zero active timers and no draft handed off when leaving. The same run verified late permission and inference results, an in-flight reviewed handoff that was discarded on departure, a successful reviewed handoff to Evaluate, navigation during a stalled real model request and readiness with the pinned test asset. Timeout regression tests accelerated the configured 45-second timer. The explicit compatibility case sent one Evaluate POST.

The public production build passed eight Chromium checks across navigation, localization, responsive layout, verified CFOP alternatives and 3D replay, CFOP/Roux/ZZ searches, progressive cancellation, local Evaluate, Library backup/restore and cloud access boundaries. The default local workflows recorded zero computation or cloud-persistence calls. The default build returned 503 for disabled direct computation and 404 for the two retired research URLs and the two excluded assets. The optional-build run passed eleven checks, including the compatibility case skipped by the public-build suite. The 54-token playback test was exercised in the focused unit suite.

The isolated focused suite passed 116 tests in 11 files. Type-check, targeted ESLint, both Webpack production builds and the frozen evidence regeneration check passed. In an earlier run with concurrent browser and build workloads, one opt-in server Evaluate test reached the existing solver deadline. It passed in the isolated rerun. The public defaults keep that server-computation path disabled.
