# AES-12 comparison coverage

Legacy remains the default. Reference Cost v1 and v2.2 are opt-in experimental profiles across full and partial CFOP, Stage Search, Algorithm Analysis, segment practice and Library reanalysis. The same analysis routine supplies both search archives and retained-set comparisons. A model change reanalyzes the retained set. Rerun search to explore a different archive. Existing candidates, playback, historical Legacy results, canonical HCA and DomainDemandV1 remain separate.

## Legacy interpretation

[Outer loads](../src/lib/evaluator/physics/ActionDemandExtractor.ts) and [optional slice loads](../src/lib/cfop-solver/substep-reference-model.ts) use one tuple per token, identical for quarter, inverse and half turns. Wide turns and rotations are unsupported in Legacy.

| Layer | Finger f | Grip g | Orientation o | Continuity c |
| --- | ---: | ---: | ---: | ---: |
| U | 0.8 | 0.1 | 0 | 0.1 |
| R, M | 1 | 0.1 | 0 | 0.1 |
| D, L | 1.2 | 0.3 | 0.2 | 0.3 |
| F, S | 1.5 | 1 | 0.5 | 0.8 |
| B, E | 2 | 1.5 | 1 | 1.2 |

The [initial state](../src/lib/evaluator/transition/HumanStateFactory.ts) has six fatigue entries at zero, two contact counts at 3, certainty 1 and continuity 1. The [mapper](../src/lib/evaluator/physics/ActionDemandMapper.ts) and [reducer](../src/lib/evaluator/physics/HumanStateReducer.ts) give these updates and cumulative results.

* Each fatigue entry adds 0.1 f. Finger sums the six positive changes, giving 0.6 Σf.
* Each contact count becomes max(1, previous − g). Grip sums absolute changes on both hands, giving min(4, 2 Σg).
* Certainty becomes max(0, previous − 0.1 o). Orientation sums losses, giving min(1, 0.1 Σo).
* Continuity becomes max(0, previous − c). Continuity sums losses, giving min(1, Σc).

These ceilings can cause ties even when the algorithms differ greatly. The state is synthetic. Its variables have no measured biomechanical units.

## Assumption registry

[Reference Cost v1](../src/lib/experimental-execution/referenceCostV1.ts) uses the unchanged baseline coefficients. All its numbers carry MODEL_ASSUMPTION. The four axes are Finger Cost, Grip Cost, Orientation Cost and Continuity Cost.

| Policy | Definition and limits |
| --- | --- |
| Layer | For q = 1 quarter or 2 half, use (0.6 q f, 2 q g, 0.1 q o, q c). No clipping. Order has no effect. |
| Wide | Take componentwise maxima before scaling. U/D pair with E, R/L with M and F/B with S. This counts simultaneous layers once. |
| Rotation | Use (0, 1, q, 1). Zero excludes rotations from layer finger cost. Actual finger effort is unknown. |
| v2.2 catalog first | Start abstract-neutral. Use the first feasible complete technique from the existing contextual catalog, then a hypothetical path. Never splice observations from different techniques. Greedy choice has no global optimality guarantee. |
| v2.2 hypothetical entry | Require top, front, bottom, back, side-wrist or slice access. Wide moves use the outer access and drive both layers together. Use the carried hold if compatible. Count explicit entry and wrist preparation when required. Neutral entry precedes cube rotations. |
| v2.2 direct | Prepare purchase, then one wrist drive for R/L/B/F/D families or hand drive otherwise. Use left for L, right for other layer families and both hands for rotation. Carry resulting hold, wrist, hand, support and center state forward. |
| v2.2 alternate | Explicit hand drive with opposite support for layers. Left lead except R family. Split half turns into two prepared quarter drives. This selectable path has its own comparison identity. |

[Coverage implementation](../src/lib/experimental-execution/coverage.ts) reuses the [catalog](../src/lib/experimental-execution/v2_1/catalog.ts), [evidence registry](../src/lib/experimental-execution/v2_1/evidence.ts), grip checks and primitive transitions. v2.1 retains its original search and semantics. Hypotheses have empty source claims. Rotation magnitude uses the physical execution token in 90° units. Center motion from slices and wide moves contributes no whole-cube rotation. Unknown contacts, digit engagement and availability remain UNKNOWN where unspecified. No prediction of fatigue, energy or speed is calibrated.

## Standalone token inventory

Each cell names a token and the origin of its selected v2.2 drive from neutral. **S** indicates a SOURCE_DESCRIBED drive detail, **C** a catalog technique with assumed drive detail, and **H** a hypothetical drive. Source support applies to individual fields only. Reference Cost v1 and the alternate policy use assumptions throughout.

| Family | Quarter | Inverse | Half |
| --- | --- | --- | --- |
| U | U S | U' S | U2 S |
| R | R S | R' S | R2 C |
| F | F S | F' S | F2 H |
| D | D S | D' S | D2 S |
| L | L S | L' S | L2 C |
| B | B H | B' H | B2 H |
| M | M S | M' S | M2 S |
| E | E H | E' H | E2 H |
| S | S H | S' H | S2 H |
| Uw | Uw H | Uw' H | Uw2 H |
| Rw | Rw H | Rw' H | Rw2 H |
| Fw | Fw H | Fw' H | Fw2 H |
| Dw | Dw H | Dw' H | Dw2 H |
| Lw | Lw H | Lw' H | Lw2 H |
| Bw | Bw H | Bw' H | Bw2 H |
| x | x H | x' H | x2 H |
| y | y H | y' H | y2 H |
| z | z H | z' H | z2 H |

All 54 standalone tokens have complete four-axis vectors in each new policy. Catalog first selected 15 source-described drives, 2 catalog assumptions and 37 hypothetical drives. B and B' retain their original A-perm restrictions for sourced techniques. No fully source-established four-axis vectors or new VIDEO_OBSERVED claims are asserted.

## Comparison and storage

Pareto and Preference reuse Turns plus the four active objectives. The identity includes model, policy, solving frame, initial physical centers and applicable search scope. Only complete compatible vectors enter the normalization population. Constant channels contribute zero. Missing values remain unranked. Continuous segment totals slice the selected full trace. Isolated analysis starts the technique model afresh on the segment's original physical state. Additive costs agree in both modes.

Segment backups bind the exact profile to the existing verified parent and segment ID. Algorithm metadata stores the selected profile as JSON. Restore checks known model versions and policy fields. Existing verified solution records retain their original storage format and support reanalysis. No database migration is required.

## Verification and limits

The [compact fixture](../tests/unit/coverage12.test.ts) runs one CFOP FR search, Roux LSE, ZZ EOCross and four full CFOP alternatives plus each verified y variant for `R U2 F2 U' F L2 F' R U2`. The 11 sequences contain 512 actions in total, with lengths 3, 3, 2, 59, 61, 59, 61, 61, 63, 69 and 71. Timings below are one Node 24.22.3 test run measuring analysis only, excluding search, replay generation and rendering. These are development samples sensitive to load and allocation.

| Profile | Complete vectors | Tokens with source-described drive detail | Analysis time |
| --- | ---: | ---: | ---: |
| Reference Cost v1 | 11/11 | 0/512 | 1.20 ms |
| v2.2 catalog first | 11/11 | 466/512 | 65.35 ms |
| v2.2 alternate | 11/11 | 0/512 | 155.79 ms |

The source count tests whether the selected token has a DRIVE primitive whose detail is SOURCE_DESCRIBED. It says nothing about the accuracy of preparation, entry, exit, contact or timing. The sample is dominated by outer turns. It is unsuitable for estimating population-wide coverage.

* 32 focused Vitest checks passed across six suites covering reference costs, policy isolation, v2.1 compatibility, retained ranking, verified execution and storage. Coverage includes empty input, long sequences, angle scaling, alternate drives, state carry, clipping and backup tampering.
* Type-check and targeted ESLint cover all changed TypeScript. Production Webpack builds completed for public and isolated Scanner configurations. Both generated 11 static pages.
* Chromium 156 passed six product checks and four Scanner checks. The Solver used one column at 320, 390, 768, 1024, 1440 and 1920 CSS pixels with text-only AES branding. Checks included model switches, ranking, playback state, segment restore, all 54 playback tokens, progressive search, manual snapshots, expiry, retake and pinned ONNX/WASM startup with synthetic camera input.
* Both builds returned HTTP 503 for disabled computation routes and 404 for the excluded illustration. Only the isolated build served the model and linked model notices. The default model URL returned 404. The 12,770,043-byte artifact matched SHA-256 `284726d2638cc8ba56dbcdb8b56109e26fcd362c689e5571c6e8b0846190af7e` at staging and over HTTP.
* [Scanner publication conditions](scanner-distribution.md) remain open. No further training or export records were provided to establish the covered materials, corresponding source package, required notices or source-offer mechanism. Owner authorization and binary identity are distinct from legal clearance. Keep production distribution disabled pending resolution and approval.
* Baseline `6c7c36dab8ee2f7c479de7bb76c3db1ac3a24d59` and this change share benchmark tree `252a5db994889d48bb876545398e539a273f26c3`. The frozen 900-search benchmark was not rerun. HCA, DomainDemandV1, APIs, Scanner weights, database and deployment configuration remain unchanged.
