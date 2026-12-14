# Advanced Solver Interface v1

## Placement

The baseline production build was inspected at 1440×900, 1280×800, 1024×768, 768×1024, 390×844, and 320×800. At the first four widths the input panel measured 380 CSS px, its editor and palette measured 628 px, and the rightmost editable element extended 265 px beyond the panel. The body masked page-level overflow, so a viewport-only test missed the defect. At 390 and 320, the existing face-only editor fit its 358 and 288 px panels.

The workflow keeps method and examples together, then input and goal controls, then verified result, playback, and supporting detail. Input grows with the available desktop width. Candidate and playback content use the remaining desktop column. Tablet and mobile use input-first single-column order. The palette wraps within its own container. A narrow editor gives priority to one accessible face and six face selectors with sticker previews. A wide editor can show the complete net. Technical tables may scroll within their own regions.

| Viewport | Baseline panel / palette (px) | Revised panel / palette (px) | Revised control overflow |
| --- | ---: | ---: | ---: |
| 1440 × 900 | 380 / 628 | 528 / 494 | 0 px |
| 1280 × 800 | 380 / 628 | 528 / 494 | 0 px |
| 1024 × 768 | 380 / 628 | 415 / 381 | 0 px |
| 768 × 1024 | 380 / 628 | 704 / 670 | 0 px |
| 390 × 844 | 358 / 324 | 358 / 324 | 0 px |
| 320 × 800 | 288 / 254 | 288 / 254 | 0 px |

The baseline had one mixed-language interface. The revised measurements were equal in JA and EN. The test measures the live panel and visible controls rather than relying on body scroll width. The full net expands the desktop input column on demand. The mobile sticker targets remain 44 × 44 CSS px. The face previews show all six faces while the focused editor exposes one at a time.

## Language and help

The root reads the `aes-language` cookie for its initial server render. Japanese is the fallback. A single React context changes the typed registry, document language and route title on the client without replacing the route subtree. Stable keys distinguish UI copy from technical identifiers, notation, user notes, and stored or benchmark fields. Numeric interpolations use `Intl.NumberFormat`. Instructional excerpts retain their source language and are marked in the trace. Some dynamic diagnostics come directly from existing solver, scanner, or account responses. Those diagnostics and some specialized trace field values can still appear in their source language.

`/help` displays the versioned product guide with stable section IDs. The shared header opens related sections in a nonmodal desktop side panel or modal mobile dialog. Closing it returns keyboard focus to its trigger. Input and proof controls also offer inline help. Demo is the hands-on walkthrough. Research explains methods and Benchmarks documents the measured snapshot.

## Shared playback and coordinates

The installed `cubing` version is 0.63.3. The supported [TwistyPlayer API](https://js.cubing.net/cubing/twisty/) exposes notation, a setup algorithm and a setup anchor. The public initialization options inspected do not accept a checked arbitrary AES facelet pattern. Instead, a lazy CSS 3D renderer places 54 stickers directly from the verified physical facelets with the declared solving frame’s color map. It does not require WebGL, a remote solve, a CDN, or an inverse-to-solved assumption.

The adapter maps each URFDLB index to an integer cubie coordinate and an outward normal. For each move it checks the proposed geometric layer rotation against the existing Cube.js-derived physical permutation. Prime turns follow the corresponding direction and half turns animate twice the base direction. At every boundary the scene is reconstructed from the next verified state. Camera rotation changes only the presentation transform. The 2D net, exact notation, current index and physical data remain available. Animation is explicit, respects reduced motion, and cancels when a candidate is replaced or the viewer is unmounted.

Complete and partial solutions, substeps, fixed-spatial candidates, Library and Trainer use the same controlled viewer. Full-solve phase and slot highlighting and experimental trace position follow the same move index as the viewer. Clicking a timeline segment seeks to its verified start or plays to its exclusive end.

## Complete solutions and recognition

The complete Solver sends the existing strict alternatives request for up to four solutions. Each returned path is replayed from the exact initial state. The initial selection minimizes HTM, then QTM, then exact notation identity. Generation order and QTM-first sorting are presentation choices. The preferred label applies to the returned set. If alternatives are unavailable, the existing canonical endpoint supplies one solution. Partial Solve continues to use the canonical endpoint.

Internal intervals are zero-based and half-open. A segment `[3,6)` displays moves 4–6. Exact phase arrays and the response’s `solvedOrder` determine boundaries. After Cross, initially complete slots are represented with empty ranges. OLL or PLL Skip also has no move range. Final AUF is shown separately when replay proves that the state before the final U-family move requires AUF only. Macro and algorithm IDs record solution provenance independently of the case label.

- **F2L** uses the repository’s 41 AES case numbers, the declared frame and existing slot normalization. The case panel names the actual corner and edge positions. Pieces trapped in another slot are classified as extraction-required. If the verified segment reaches a numbered case before completing the slot, its actual move index is available. No extra pairing or insertion boundary is inferred.
- **OLL** uses [J Perm’s OLL numbering](https://jperm.net/algs/oll). Signatures identify orientation independently of last-layer permutation and U setup. The registry covers 57 unsolved classes and Skip.
- **PLL** uses [J Perm’s PLL names](https://jperm.net/algs/pll). The registry recognizes 21 named permutation classes under pre/post AUF, plus Skip and AUF-only. Reflections are not used for normalization.
- The reference generator derives factual signatures from the instructional notation, verifies inverse/forward physical replay, checks the prerequisites, and rejects disagreements or name collisions. Reference notation is used for classification only. Solver technique IDs can therefore indicate weighted fallback for named cases such as H or Z. Case diagrams render the actual pre-stage stickers.

To reproduce the signatures, download `https://jperm.net/lib/oll.js` and `https://jperm.net/lib/pll.js` as local data files and run `pnpm exec tsx scripts/generate-cfop-case-signatures.ts oll.js pll.js`. The generator extracts labels and notation without executing the downloaded scripts. It is separate from the application bundle.

The interface targets [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/). Keyboard reflow and focus checks are scoped to the tested Chromium workflows and do not establish full accessibility conformance.

### Verified complete-solve fixture

Input scramble `R U2 F2 U' F L2 F' R U2` returned four verified solutions. The UI selected generation candidate 2 (Cross variant), at 59 HTM / 65 QTM. It tied candidate 1 on both totals and ranked first by exact notation identity.

| Segment | Internal interval | Displayed moves | Recognition at entry |
| --- | --- | --- | --- |
| Cross | [0, 5) | 1–5 | |
| F2L FL | [5, 11) | 6–11 | Extraction required: DBL corner, UB edge |
| F2L BL | [11, 18) | 12–18 | Extraction required: DFR corner, UB edge |
| F2L FR | [18, 25) | 19–25 | Extraction required: DBR corner, UL edge |
| F2L BR | [25, 33) | 26–33 | AES F2L 21 |
| OLL | [33, 46) | 34–46 | OLL 38 |
| PLL | [46, 59) | 47–59 | PLL Rb |

A separate fixture verifies an AUF-only segment. The J Perm data used to generate the committed signatures had SHA-256 values `d893a359ccbbf66d808469414302933317393bf18b9cfb848f6f126a3c09b3f0` for OLL and `c455bd663c80a96ad8d1604aceac8c421000203191c2518060c1ba21e6a10689` for PLL.

### Screenshots

Baseline editor views at [1440](advanced-solver-interface/before/editor-1440.png), [1280](advanced-solver-interface/before/editor-1280.png), [1024](advanced-solver-interface/before/editor-1024.png), [768](advanced-solver-interface/before/editor-768.png), [390](advanced-solver-interface/before/editor-390.png) and [320 CSS px](advanced-solver-interface/before/editor-320.png). [Original homepage](advanced-solver-interface/before/home.png)

Revised [homepage](advanced-solver-interface/after/home.png), [Solver input](advanced-solver-interface/after/solver-input.png), [desktop editor](advanced-solver-interface/after/editor-1440.png), [full-net editing](advanced-solver-interface/after/editor-full-net.png), [mobile editor](advanced-solver-interface/after/editor-390.png), [complete candidates](advanced-solver-interface/after/complete-candidates.png), [timeline](advanced-solver-interface/after/timeline.png), [case detail](advanced-solver-interface/after/case-detail.png), [3D playback](advanced-solver-interface/after/playback-3d.png), and [contextual help](advanced-solver-interface/after/help.png).

### Verification and renderer cost

44 focused unit and API integration tests passed across five files. The recognition tests cover all 41 AES F2L classes in every slot and U setup, 216 legal OLL configurations with and without last-layer permutation, and 288 legal PLL configurations. Adapter checks include all 54 plain, prime and half-turn tokens across outer faces, slices, wide moves and whole-cube rotations. Type-check, targeted ESLint and the existing Webpack production build passed.

Two Chromium 156.0.8078.79 production-build flows passed. They exercised immediate locale changes on each main route, locale persistence on reload, sticker edits, help focus restoration, live search during a locale change, four full-solve candidates and their replay boundaries, exact partial replay, single-solve fallback, playback speed and reduced motion, stale animation cancellation, Roux LSE with displaced centers, wide and rotation variants, Library save and Trainer replay. Physical camera use and dedicated screen-reader testing were outside this verification.

The first 3D activation in the Chromium run took 318 ms from the scripted click to the first animation frame after the 54-sticker scene mounted. One lazy JavaScript chunk fetched on activation measured 3,372 decoded bytes and 2,081 transferred bytes including response headers. This is a single observation on the test host. The renderer uses the existing verified transitions and CSS, with no additional package. The generated AES-07B summary still matched its frozen evidence, and the 900-search benchmark was not rerun.
