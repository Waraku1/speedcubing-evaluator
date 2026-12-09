# AES product experience

The homepage keeps the Evaluate workbench. The introduction links to Solver, the reviewed Scanner workflow and the browser-local Library. The shared navigation marks the current page and groups the account records, Saved analyses and Procedure logs. Each route keeps its address and the existing authentication behavior.

## Solver input and workflow

Choose Scramble, sticker editor, Scanner or Facelets. Scramble parses the entire sequence using the existing notation parser, then replays it from solved with Cube.js. Preview shows the resulting physical cube. Applying an invalid sequence is unavailable, and the current input remains in place. CFOP applies a canonical-center copy. Roux and ZZ keep physical facelets in the declared input basis. Frame target colors are separate from current center positions.

Each method retains an independent draft for the open Solver session. Copying another draft is explicit. For CFOP, copying a physical state uses an upright canonical copy and preserves the source draft. Switching methods terminates the outgoing search. Routes still accept the Evaluator's validated facelet handoff. The Scanner still requires local acquisition, review and transfer through Evaluate. The fixed-center sticker editor preserves unknown stickers and leaves movable-center drafts intact.

Goal and strategy are always visible. Frame, slot, depth, model and other search options are grouped under Advanced settings. Results distinguish the proof scope, budget, retained candidate counts and incomplete observations. The plot and list select the same candidate. The candidate panel shows its verified goal, position, actual notation, playback, experimental trace, and explicit copy and save actions.

Changing model or starting profile reanalyzes retained candidates in batches and keeps selected playback in place. An explicit Re-search explores paths under the new settings. Pareto classifications are scoped to the full configured model and goal. The two-dimensional plot projects those classifications. Source descriptions, modeled assumptions and unknown fields are visible in the existing model traces.

## Verified example registry

| Example | Goal | Input | Search and model |
| --- | --- | --- | --- |
| 01 Beyond shortest | CFOP F2L, FR, D/F | `R U R' U2 R U R'` | Standard multi-objective, +2, Legacy Reference Model, slices enabled, experimental slice estimates disabled |
| 02 Human execution | CFOP OLL, D/F | `R U R' U R U2 R'` | Standard multi-objective, +2, v2.1 right preference and abstract-neutral start |
| 03 Roux LSE | Fixed-spatial LSE, D/F | `M U M2` | Standard Shortest Search, Legacy Reference Model, raw movable centers |
| 04 ZZ EOCross | Fixed-spatial EOCross, D/F | `F R` | Standard Shortest Search, Legacy Reference Model |

Loading an example configures input and options. The user starts the search explicitly and confirms before replacing an edited target draft. Standard ZZ stages require the declared target centers at entry. The interface reports displaced centers while preserving the input. Existing v1 Library entries still replay under their original stored goal contracts.

## Library and verification

Library and practice history remain local to the browser. The backup controls keep the CFOP and Roux/ZZ formats and the independent research export versions. After saving, the Solver links to the Library detail and practice. Existing Library links remain valid.

The product smoke uses headless Chromium on the Webpack production build. It checks actual search, reanalysis, copy-safe draft changes, playback and practice. The browser screenshot set uses 1440 × 900 desktop and 390 × 844 mobile viewports. Width checks also run at 1280 × 800 and 768 × 1024. Physical camera behavior requires real hardware verification.

### Chromium screenshots

[Homepage](product-experience/screenshots/01-home-desktop.png) · [Solver and trade-off plot](product-experience/screenshots/02-solver-desktop.png) · [Selected candidate](product-experience/screenshots/03-candidate-desktop.png) · [Mobile Solver](product-experience/screenshots/04-solver-mobile.png) · [Library](product-experience/screenshots/05-library-desktop.png) · [Mobile candidate list](product-experience/screenshots/06-mobile-candidates.png)
