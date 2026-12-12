# AES-11 execution experience

[Draft PR #32](https://github.com/Waraku1/speedcubing-evaluator/pull/32) continues from `b0a69a005b19be2bb781078c36caa62adec95f6e` on AES-10 parent `4e03c45e0d77823d1d19f9e52a2f43a79a78a765`. Application revision tested here is `bd116c5ff88ba55a730cd32b7a6cf31ee31dc91b`.

## Interface

Chromium screenshots of the English Solver at the same viewport sizes, using the default input in each production build.

| Viewport | Before | After |
| --- | --- | --- |
| 1440 × 960 | [Desktop](execution/before-1440.png) | [Desktop](execution/after-1440.png) |
| 390 × 844 | [Mobile](execution/before-390.png) | [Mobile](execution/after-390.png) |

One light theme uses system type, neutral surfaces, cobalt actions, visible focus and consistent spacing. The cube palette and notation remain stable. The shared playback starts in [3D](../public/guide/playback.png). Drag, press arrow keys or orbit in quarter turns without changing the replay. [2D](../public/guide/inspection.png) shows all faces and takes over if 3D support or rendering fails. Reduced motion skips turn animation. Both views read the same verified states.

Product Guide and contextual Quick Guide cover [Net](../public/guide/net.png), [Face](../public/guide/input.png), [search](../public/guide/search.png), [rotation groups](../public/guide/execution.png), [ranking](../public/guide/comparison.png), [segments](../public/guide/segments.png) and [Library](../public/guide/library.png). Product names, primary actions and metrics stay in English. English and Japanese explanations use the existing locale provider without remounting workflows. User-entered names and moves are preserved.

## Scanner

The [Scanner illustration](../public/guide/scanner.png) is a real browser capture with **synthetic camera observations**. It provides no physical recognition accuracy measurement.

* Manual capture is the default. The rendered snapshot includes pose, generation, pose epoch, request ID, monotonic timestamp, observed centers and canonical faces. Capture now and Finish & review consume that displayed object. Freezing the pose invalidates pending results before acceptance.
* `SCAN_POSE_V1` maps top, left and right to U/R/B for pose 1 and D/F/L for pose 2. Only centers are assigned. Contradictions remain local diagnostics with an orientation check. Mirroring changes presentation. Neither the confidence gate nor the geometry gate depends on center classification.
* After six seconds the UI warns and clears observations. With no current geometry, review starts with fixed centers and UNKNOWN elsewhere, retaining other accepted poses. Retaking a pose clears that pose. Optional Auto capture uses a strict majority over three fresh frames.
* Review remains mandatory. Incomplete drafts can be corrected in Solver. Physical validation still gates solving. The model, weights and confidence threshold are unchanged.

## CFOP verification

Original candidates use their existing verified replay directly. **Generate Y variants** runs only on request and keeps the selected candidate. The [planner](../src/app/solver/execution-plan.ts) considers four y frames at nonempty verified segment starts. Dynamic programming keeps the lowest cost per direction and rotation count. A back turn costs 3, a left turn 1 and a frame change 4. A maximum of three rotations includes restoring the frame. The best nontrivial path is optional even if the original has a lower cost. This heuristic supplies an alternative for inspection. It makes no speed, fatigue or global optimality claim.

For yaw transform R, canonical state S and move m, the displayed turn t must satisfy `t(R(S)) = R(m(S))`. The planner derives t from the oriented centers, applies existing physical sticker permutations and checks every transformed turn and original segment boundary. It checks the aligned cross and previously solved slots against the canonical state. Existing phase checks enforce F2L, OLL, PLL and the requested partial goal. Cube.js independently replays the complete execution including rotations. The last nonempty segment restores the exact canonical endpoint, including for a partial solve. No phase algorithm is replaced.

The [focused fixture](../tests/unit/execution-experience.test.ts) checks 18 face turns in four frames (72 conjugations). Four verified alternatives for `R U2 F2 U' F L2 F' R U2` through Cross, F2L, OLL and PLL yield 16 variants and 76 boundaries, including empty segments. A separate BR → FR fixture tests back-slot provenance, continuous hand state and altered-record rejection.

## Storage and practice

The timeline preserves the verified phase and slot order, including AUF when present. Bounds are zero-based half-open action ranges. Buttons expose one-based global and local indices. Rotations count as actions separately from turns and modeled grip changes. Jump, play, analyze and save are available for nonempty segments.

[Segment records](../src/lib/local-library/records.ts) use kind `segment`, version `cfop-segment-v1`, and a SHA-256 content ID. They carry parent input and CFOP source, original or directed identity, method, goal, index, phase, slot, case classification when available, bounds, notation, both physical endpoints, starting center order and the model profile. Import rebuilds the parent and the selected plan, checks slot preservation and compares the reconstructed record. The timestamp is validated separately. Practice replays just the saved interval from its actual initial state.

The existing IndexedDB v1 snapshot and `AES_LOCAL_LIBRARY` v1 backup envelope accept the new record kind. There is no database upgrade or conversion of existing solutions. Existing solution validators, metadata, tags, favorites, legacy migration and Trainer history remain in place. Use an AES-11-capable reader for backups containing segments. Segment playback is separate from timed Trainer records.

## Execution and ranking

The [analysis adapter](../src/app/solver/execution-analysis.ts) runs Legacy Reference, stateful v1, v2 or v2.1 once across each candidate. Continuous segment totals slice the primary trace using the verified bounds. Isolated totals initialize the selected model afresh on the same segment's exact playback. The continuous evidence view exposes the original model trace. Unsupported observations remain UNKNOWN, including unsupported legacy rotation sequences. HCA and canonical DomainDemandV1 are unchanged.

HTM and QTM count face turns with their respective metrics. The Turns count excludes rotations. The Actions count includes them. Each column sorts in either direction. Shortest uses HTM. Pareto and Preference use turns plus the four selected model objectives. [Preference ranking](../src/lib/ui/preferenceRanking.ts) uses only complete finite vectors with the same comparison identity in the current result set. Each channel scales to its observed min and max. Constant channels contribute zero. Finite nonnegative weights must have a positive finite total. Lower scores fit the chosen weights better. Incomplete rows remain visible and unranked in both directions. Ties use HTM, QTM, parent ordinal and original before variant. Progressive ranks can change as candidates arrive. Selection and playback are tied to plan identity.


## Focused checks

The measured run used Node 24.22.3 and Chromium 156 on Linux. The original plan reused the parent's playback array. Measuring only the calls to `directedPlan` after canonical verification gave **79.91 ms total for 16 plans**, about 5.0 ms per plan, with concurrent builds. This includes verification and excludes search, rendering and execution-model analysis. It is a single development measurement.

| Check | Result |
| --- | --- |
| Focused Vitest | 45 passed in six files covering execution experience, advanced Solver, product usability, Scanner, local-first storage and server computation policy |
| Type-check and lint | `pnpm type-check` passed. ESLint passed for all 33 changed TS and TSX files |
| Webpack | Production builds passed with default flags and with the isolated Scanner flag. Both generated 11 of 11 static pages |
| Isolation | Default model URL returned 404. The isolated build served 12,770,043 bytes matching the pinned SHA-256 and exposed model notices and license links. Both builds returned 404 for the excluded image and 503 for evaluate, CFOP and alternatives POSTs |
| Chromium, default | 8 passed across [product usability](../tests/e2e/product-usability.e2e.ts) and [local-first](../tests/e2e/local-first.e2e.ts). The checks exercised all 54 tokens against Cube.js at each step, reduced motion, simulated 3D unavailability, grouped indices, partial solves, model changes, Pareto, Preference, UNKNOWN, locale switches, active search, playback, segment save, reload and fresh-context backup restore. They also covered guest migration, Trainer, tags and account controls. No default computation or cloud persistence requests were observed |
| Chromium, isolated Scanner | 17 [Scanner checks](../tests/e2e/scanner.e2e.ts) passed, including zero observations, wrong and unknown centers, exact asymmetric snapshot review, mirror mapping, expiry, retake, cleanup, late responses, handoff and real ONNX/WASM startup using synthetic camera input |

An additional Chromium check independently replayed the rendered notation for four originals and their four variants. All 28 full-solution boundaries matched under the tracked yaw and all four returned to the canonical solved state. With Preference and the continuous evidence panel open, the smallest move buttons were 44 × 44 px and the document fit at all four widths. The final captures of both Solver viewports matched the linked after images byte for byte.

Chromium checked Solver, Library, Guide, Evaluate and Scanner at 320, 390, 1024 and 1440 CSS pixels. Document widths matched the viewport. The sampled visible buttons, selects and header links fit the viewport and measured at least 24 × 24 px. First keyboard focus had a 3 px outline. For white and canvas backgrounds the minimum calculated contrast was 15.79:1 for ink, 5.95:1 for muted text, 6.67:1 for accent and 5.53:1 for focus. Wide comparison tables use their own scroll regions. The checks cover the sampled controls and color pairs. A full accessibility audit remains outside this verification.

## Release boundary

Scanner remains off by default. The isolated development build staged the authorized model with SHA-256 `284726d2638cc8ba56dbcdb8b56109e26fcd362c689e5571c6e8b0846190af7e`. No model binary or unverified illustration is included in this change. Before publication resolve the applicable AGPL Corresponding Source, scope of notices and source offer described in [Scanner distribution](scanner-distribution.md), then obtain release approval. Physical recognition and human performance remain unmeasured.

The Git tree IDs of `benchmark` and `src/lib/research` matched the AES-11 baseline (`252a5db994889d48bb876545398e539a273f26c3` and `368f0eca252cf9dcc70e7d71de60dd30dc501438`). The 900-search benchmark was not rerun. No production flags, schemas, API routes, dependencies or deployment settings changed.
