# AES-10 Product Usability

AES-10 starts at AES-09C commit `1559b1594ca9c2faf48b745e63f5ccb3c5d3a94a`. The public distribution uses local computation and excludes the Scanner ONNX model. The stacked branch disables automatic Vercel deployment.

## Unified Solver

The root opens `/solver`. The main tools are Solver, Library and Scanner when the build includes the pinned model. Solver exposes Full Solve and CFOP Partial Solve, CFOP/Roux/ZZ Stage Search and Algorithm Analysis. The legacy Evaluate workbench remains available at `/evaluate`. Existing Solver examples, direct saved-record routes, IndexedDB stores, exports and canonical evaluation contracts remain available.

Algorithm Analysis replays up to eight entered sequences from the same physically valid input. It checks each move against the independent sticker permutation implementation. The sequences receive the selected execution model’s observations without goal search or shortest claims. Its optional Cube Evaluation action uses the existing local Cube.js worker for a complete verified solution and canonical DomainDemandV1. The resulting record can be saved in the browser. Diagnostic details retain request and build metadata, implementation status and trace.

The editor defaults to Net. The compact net shows all six labeled faces in two columns when the conventional four-column shape would make targets too small. Face view uses adjacent center colors derived from the outside-view sticker geometry. The browser remembers the chosen editor view. The language toggle keeps principal headings and commands in English and updates explanations and accessible descriptions without replacing the running workspace.

## Scanner

Scanner remains a first-class feature. The AES-10 distribution amendment records the owner’s model authorization, the independently verified ONNX metadata and the AGPL publication requirements. The default distribution ships without the ONNX. [Scanner distribution policy and build instructions](scanner-distribution.md)

Automatic capture may finish when three fresh observations give all three expected centers a strict majority. A sample must agree with at least two expected centers and contain no contradictory center. Samples expire after six seconds. The runtime also requires a fresh camera frame and rejects results from an earlier pose session. Capture now accepts a smaller sample set, and Finish & review works with missing poses. Unknown or ambiguous stickers are left UNKNOWN. Unobserved faces use the fixed center convention. Review is mandatory and the Solver validates physical solvability before enabling work.

The display mirrors by default when the camera reports front-facing mode. The Mirror view control reflects the composed preview together with its overlay and swaps the left and right guide labels. The worker and the existing `SCAN_POSE_V1` mapping use raw camera coordinates. Diagnostics count missing detections, scores below 0.5, invalid geometry, contradictory centers and color uncertainty, and show the last inference latency. They stay in memory. The 45-second model startup limit and the cancellation and navigation recovery behavior carry forward.

A Scanner launch from Solver creates one bounded, expiring transfer in the current tab. Its return route is fixed to `/solver`. The reviewed payload uses `SCANNER_DRAFT_HANDOFF_V1` and restores the chosen workspace, method, stage, target, solving frame and applicable search settings. Camera drafts use canonical sticker coordinates so incomplete input opens in the editor. The transfer is consumed once.

## Comparison and Preference Score

Complete CFOP solutions expose HTM and QTM. Stage Search and Algorithm Analysis expose counted turns and the active execution model’s four objective channels. Supplementary counts are total actions and outer, slice, wide and rotation tokens. Known per-channel observations remain visible when another metric is UNKNOWN. Numeric sorting supports both directions and places missing observations after known ones. Collapsed ranking shows the actual first ten rows. Sorting and streamed updates retain the selected algorithm and playback position.

| View or model | Primary metrics |
| --- | --- |
| Full and Partial Solve | HTM counts each verified face turn once. QTM counts half turns as two quarter turns. |
| Stage Search and Algorithm Analysis | Turns counts outer, slice and wide tokens once. Whole-cube rotations contribute to Actions and Rotations. |
| Legacy Reference Model | Finger, Grip, Orientation and Continuity are the accumulated model reference estimates. |
| Stateful Experimental Execution | Finger Engagements, Grip Changes, Rotation Magnitude in 90° units and Preparation Breaks. |
| Evidence-grounded v2 | Drive Engagements, Grip Changes, Rotation Magnitude in 90° units and Preparation Events. |
| Evidence-grounded v2.1 | Drive Events, Grip Changes, Rotation Magnitude in 90° units and Preparation Events. |

The scrollable comparison region reveals the extra columns on narrow displays. Shortest starts in ascending turn order. The metric selector changes the display order independently of search.

Shortest and Pareto use the existing goal and comparison semantics. Preference Score is an experimental display ranking over complete compatible vectors in the current retained comparison snapshot. Each of the five minimized objectives is scaled between the snapshot's minimum and maximum. Constant channels cost zero. Nonnegative weights with a positive total are divided by their sum. The weighted normalized costs are added and lower scores rank first. The equal, fewer-turns and execution presets are editable examples. Incomplete and incompatible rows remain available without a composite. A running search labels scores provisional, and the JSON export records the snapshot bounds, weights, comparison identity and individual scores. The ranking does not modify search or measure a person's speed.

## Product Guide

The English screenshots below come from Chromium running a production Webpack build. The Scanner screenshot shows an actual browser review of a synthetic fixture. Camera footage and physical-camera recognition were not used to create it.

| Topic | Screenshot |
| --- | --- |
| Net and Face editing with adjacent centers | [Cube input](../public/guide/input.png) |
| Stage configuration and search | [Stage Search](../public/guide/search.png) |
| Preference controls and comparison | [Candidate Comparison](../public/guide/comparison.png) |
| Selected candidate and controls | [Playback](../public/guide/playback.png) |
| Records and backup | [Library](../public/guide/library.png) |
| Partial review with UNKNOWN | [Scanner review](../public/guide/scanner.png) |

## Verification

The browser runs used Chromium 156.0.8078.79 and Node.js 24.22.3 against two Webpack production builds of `22a61eac651c14c09a6e0c836062b1c9b11a78a2`. The Scanner-enabled build was isolated on localhost with the original pinned test model. The public build returned HTTP 404 for the model binary and HTTP 503 for the disabled Evaluate, CFOP and alternatives computation APIs.

- Six public Chromium checks passed. They covered unified and legacy routes, both locales, all six editor guides, responsive layouts, Full and Partial Solve, progressive CFOP and verified Roux/ZZ goals, metric sorting and preference weighting, playback, local Evaluate, Library migration and backups, and guest cloud access boundaries. The default local workflows made zero computation or cloud-persistence calls.
- Fifteen Scanner-enabled Chromium checks passed. They covered three-sample automatic capture, manual review with zero through two observations, incomplete review and handoff, mirrored guides, rejected centers, preservation of physical orientation, model startup, stalled requests and the existing navigation and cancellation regressions.
- The 124 focused unit and integration tests, type-check, targeted ESLint and frozen evidence check passed. Tests include the 54-token playback contract, asymmetric geometry fixtures for both scanner poses, and canonical Demand and API contracts. The 900-search benchmark was not rerun.

Recognition accuracy, the original physical 4/5 symptom and front/rear preview ergonomics still need real-camera verification.
