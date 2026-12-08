# Evidence-grounded Execution Model v2.1

The Solver and Algorithm Library offer `evidence-grounded-execution-v2.1` as an opt-in experimental model. HCA Documentation v1 remains the canonical source of truth for DomainDemandV1. The Legacy Reference Model, Stateful Execution Model v1, and Evidence-grounded Execution Model v2 keep their definitions. v2.1 research exports use the browser-local `aes.executionResearch.v2.1` namespace and carry the model and full profile. Library algorithms, backups, Trainer progress and earlier research records retain their formats.

## Instructional evidence

The registry defines section, URL, claim, related technique IDs, context, and limits. Each field has its own provenance. We retain `SOURCE_DESCRIBED` for instructional descriptions, `VIDEO_OBSERVED` for video observations, `DERIVED_GEOMETRY` for replay, `MODEL_ASSUMPTION` for simulation choices, and `UNKNOWN` for unavailable values. This work used public instructional text. The existing CV-BASIC, CV-ADVANCED, and JPERM claims carry forward.

| Source and sections | Added scope |
| --- | --- |
| [RUWIX-FINGERTRICKS](https://ruwix.com/the-rubiks-cube/fingertricks/), **Finger tricks on the standard 3x3 cube** | Right-wrist R/R2 setup, different setup for R′, left hand supporting the rest of the cube, instruction to invert the technique for L, and index U/U′ pushes. Its B example describes a physical reorientation followed by a remapped top turn; the registry records it without adding a direct technique or concealing a rotation. |
| [SPEEDSOLVING-FINGERTRICKS](https://www.speedsolving.com/wiki/index.php/Finger_tricks), **Wrist move**, **DeeDubb Fingertrick Notation**, **Tloh Fingertrick Notation** | R/L wrist mechanism and separate representations for digit, piece and grip. The F2′ example names right thumb and left index. S-family examples specify digits and grips inside particular algorithms. These annotations remain registry-only because an applicable setup and drive timeline are unspecified. The annotated A-perm supports the specific right-ring B′ and left-index B entries described below. |
| [CV-BASIC](https://cubevoyage.net/how-to-solve/intermediate/correct-solving-style/), **Basic holding and turning**, **R/L turning**, **U/F/B trigger techniques** | Named support roles, a right-hand hold that can serve R and U, and changes to the hold for particular F and B′ triggers. Timing, availability outside the described action, and digit trajectories remain unspecified. |

The Tloh entries apply only to `R' B' R U' R D R' U R D' R2 B R` at the annotated indices, after the corresponding R′ wrist or continuous CCW R2 wrist technique. The source's `R2′` annotation supplies the counterclockwise direction in that context. Representing that path as continuous is a model choice, and the display retains the single mathematical `R2` token.

## Wrist techniques and compatibility

A DRIVE primitive records `FINGER_DRIVE`, `WRIST_DRIVE`, `HAND_DRIVE`, `COMBINED_DRIVE` or `UNKNOWN`, with field provenance for the hand, active and supporting digits, contact and any direction. Turn units describe the action's geometric contribution. A wrist drive leaves independent active digits unknown even when the entry contacts are described. The inherited whole-hand U push counts as one simultaneous drive, and a two-trigger U2 counts as two drives.

| Token | Wrist drive and entry |
| --- | --- |
| `R` | Right wrist clockwise. Right thumb at the bottom edge, fingers toward the top pieces, left hand supports the rest of the cube. |
| `R'` | Right wrist counterclockwise. Right thumb on the front, fingers toward the back, left hand supports the rest of the cube. |
| `L'` | Left wrist counterclockwise. Modeled mirror of the R hold with left thumb at the bottom edge and fingers toward the top pieces. |
| `L` | Left wrist clockwise. Modeled mirror of the R′ hold with left thumb on the front and fingers toward the back. |
| `R2`, `L2` | Each side has clockwise and counterclockwise alternatives. Each direction has a single 180° drive or two separate quarter drives with an explicit modeled wrist reset. Each realizes one mathematical half-turn token. |

The text supports the right entry regions for the thumb and first three fingers. The order of contact primitives is modeled. The source instructs inverting the method for L; reflected contact details, opposite-hand support, quarter-turn end phases and half-turn approaches are explicitly modeled. The left reflection is an assumption about technique, with anatomical feasibility still to be tested. A half-turn ending wrist phase and post-turn contact locations are unknown. No force, duration or wrist path is inferred.

- **COMPATIBLE** means the abstract hold, wrist phase and named availability constraints permit the next technique. Entering the right-side hold establishes modeled availability of the right index for top drives, informed by the CV R/U description. The left-side counterpart is a mirrored assumption. Known support reservations still apply.
- **CONFLICT** means a known required capability, phase, or contact opposes the carried state. A declared hold or phase entry can resolve the first two with an explicit reposition. A conflicting known support reservation rejects that path unless the primitive sequence explicitly releases the digit.
- **UNKNOWN** means a requisite part of the state is unspecified. An unknown hold or wrist phase can lead to a declared hypothetical setup. Entry from an unknown hold leaves the Grip Changes count unknown. If the hold permits the move but the named digit's availability is unknown, the trace may carry a hypothetical drive with no inferred reposition. Its compatibility remains unknown.

A support reservation is separate from contact location. The simulator invalidates known contacts after a layer drive when available location information does not establish their trajectory. An unsupported rotation still updates physical centers through verified replay and leaves hand execution unknown. Abstract wrist phases are compatibility requirements, without units or a measured range of motion.

## Observations and selection

The v2.1 Pareto objectives, in displayed order, are Normalized Turn Count, Drive Events, Grip Changes, Rotation Magnitude and Preparation Events. Each independent DRIVE primitive adds one, regardless of its number of participating digits. Grip Changes counts explicit transitions between distinct known holds. Preparation Events counts explicit modeled repositioning, including an intra-hold wrist reset. A source that leaves required preparation unspecified can leave the count unknown. Rotation Magnitude counts physical whole-cube rotation in 90° units from replay. The resulting values are hypothetical event counts and geometry, with no calibration to effort, speed, force, fatigue or comfort.

Finger Drive Engagements, Wrist Drive Events, Hand Drive Events and Contact Changes are supplementary, with known action coverage shown for each channel. An unknown contribution makes the total unknown. A wrist or whole-hand drive can add a Drive Event while independent finger engagements remain unknown. Contact Changes is conservative because even a described contact at setup can become unknown during the turn.

The bounded width-four beam favors coverage of comparison objectives, then nondominance and lexicographic objectives for complete vectors. It breaks ties by the number of compatible steps, hand preference and technique ID. Retention also reserves space where possible for alternative wrist segmentation or observation vectors and distinct compatible states. Physical equivalence alone cannot combine technique histories. The Solver compares primary summaries within identical model, catalog, transition, beam, observation, evidence, start, hand preference and solving-frame identities. Incomplete candidates remain available outside Pareto comparison. Workers return summaries and build detailed traces on selection. Shortest-turn proof still concerns normalized puzzle turns. The technique beam makes no claim of exhaustive execution optimization.

## Reproducible benchmark

Run `pnpm exec tsx scripts/experimental-execution-coverage.ts` for diagnostic JSON and independently replayed Solver fixtures. Add `--diagnostics-only` for deterministic coverage without search timing. The nine sequences start from the same solved cube, D/F frame, right-hand preference, and abstract-neutral posture in both versions.

v2 contains 33 techniques across 11 exact tokens: `D D' D2 F F' M M' M2 U U' U2`. v2.1 contains **49** techniques across **17 unrestricted** tokens (the previous 11 plus `R R' R2 L L' L2`) and the **two contextual** tokens `B B'`. The other **35** tokens have no hand technique: `F2 B2`, all 18 wide turns, all E and S turns, and all nine rotations. B/B′ remain unsupported outside the annotated context.

| Diagnostic sequence | Modeled actions v2 → v2.1 | Explicit repositions in trace v2 → v2.1 | v2.1 drive / grip / rotation / prep |
| --- | ---: | ---: | --- |
| `R U R' U'` | 2 → 4 | 3 → 1 | 4 / 1 / 0 / 1 |
| `R U R'` | 1 → 3 | 1 → 1 | 3 / 1 / 0 / 1 |
| `L' U' L` | 1 → 3 | 2 → 1 | 3 / 1 / 0 / 1 |
| `R U R' U R U2 R'` | 3 → 7 | 3 → 1 | 8 / 1 / 0 / 1 |
| `R U2 R' U' R U' R'` | 3 → 7 | 5 → 1 | 8 / 1 / 0 / 1 |
| `F R U R' U' F'` | 4 → 6 | 5 → 3 | 6 / 3 / 0 / 3 |
| `M2 U M2 U2 M2 U M2` | 7 → 7 | 7 → 1 | 12 / 1 / 0 / 1 |
| `R U R' U' R' F R2 U' R' U' R U R' F'` | 7 → 14 | 10 → 6 | 14 / 4 / 0 / 6 |
| `Rw U R' U' Rw' F R F'` | 4 → 6 | 5 → 6 | Unknown / Unknown / 0 / Unknown |

One of nine sequences is comparable in v2 (H-perm) and eight of nine in v2.1. The traces cover 32 → 57 modeled actions out of 59. Reposition counts include the events present in partial traces, so those counts do not stand in for missing totals.

| Channel | v2 known actions / 59 | v2.1 known actions / 59 |
| --- | ---: | ---: |
| Drive Engagements (historical objective) | 32 | — |
| Drive Events | — | 57 |
| Grip Changes | 9 | 55 |
| Rotation Magnitude | 59 | 59 |
| Preparation Events | 32 | 57 |
| Finger Drive Engagements (supplementary) | — | 29 |
| Wrist Drive Events | — | 57 |
| Hand Drive Events | — | 57 |
| Contact Changes | 1 | 0 |

Primary primitive fields in the benchmark contain 154 → 522 instructional descriptions, 51 → 226 model assumptions, and 147 → 331 unknowns. These raw field counts include hand, digits, contact and detail, and also mechanism, direction and support digits where defined in v2.1. They exclude aggregate observations, including geometric rotation counts. Neither primary set records video observations. More comparable vectors indicate expanded catalog and simulation coverage.

### Exact primary traces

The trace for Sune uses the right-preference abstract-neutral profile. The left-handed F2L example uses the left-preference abstract-neutral profile. In both, the initial neutral-to-side entry is the sole `REPOSITION`. Each later step reports `COMPATIBLE`. On each wrist drive the active digit count and post-drive contact locations are unknown.

| Sequence | Token and primary technique | Drive |
| --- | --- | --- |
| Sune | `R` · `r-wrist` | Enter right-side hold, right CW wrist |
| | `U` · `u-right-index-thumb-top` | Right index pull, with right thumb set on U |
| | `R'` · `rp-wrist` | Right CCW wrist, using the front thumb entry |
| | `U` · `u-right-index-thumb-top` | Right index pull, with right thumb set on U |
| | `R` · `r-wrist` | Right CW wrist, using bottom-edge thumb entry |
| | `U2` · `u2-right-double` | Right index then right middle, with ring support |
| | `R'` · `rp-wrist` | Right CCW wrist, using the front thumb entry |
| Left F2L | `L'` · `lp-wrist` | Enter left-side hold, left CCW wrist with modeled bottom-edge thumb |
| | `U'` · `up-left-index-trigger` | Left index trigger, digit assignment modeled |
| | `L` · `l-wrist` | Left CW wrist, using the modeled front thumb entry |

Sune's primary objectives are **7 turns, 8 drives, 1 grip change, 0 rotation, 1 preparation**. The left F2L primary has **3 turns, 3 drives, 1 grip change, 0 rotation, 1 preparation**. Explicit placements can occur inside a carried hold and are shown in the timeline.

### Solver fixtures

The CLI verifies candidate playback and F2L, OLL or PLL goals. Search time includes model evaluation and varies with hardware, cache order and budget. The figures below are a single local run with v2 before v2.1 in each row. They do not estimate relative performance.

| Fixture | Proof | v2 ms | v2.1 ms | Comparable v2 → v2.1 | Incomplete retained v2 → v2.1 | Verified v2.1 example |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| F2L Standard | 3 | 1,410 | 222 | 0 → 25 | 12 → 12 | `R U' R'` |
| OLL Standard | 7 | 2,400 | 2,400 | 2 → 6 | 6 → 6 | `R U2 R' U' R U' R'` |
| PLL Standard | 7 | 2,400 | 2,401 | 4 → 4 | 12 → 12 | `M2 U M2 U2 M2 U M2` |
| F2L Deep | 3 | 1,902 | 2,888 | 3 → 107 | 12 → 12 | `R U' R'` |

OLL and PLL reached the Standard budget. Incomplete counts describe retained incomplete candidates under the existing archive cap. Comparable counts include the archive's full comparable set before display limits.

## Held-out validation

Collect independently annotated recordings from a separate corpus, across different solvers and hand preferences, with suitable camera angles for grip, support and wrist motion. Predefine what counts as one independent drive and when a posture shifts. Report annotator agreement, per-field unknown rates and coverage before comparing predicted events to observations. Include unsupported tokens, context switches and conflicting annotations. Test continuous versus separated half turns and mirrored starts explicitly. Treat execution-time comparisons as a distinct study with matched starting conditions, repeated trials and uncertainty. The current profile is instructional and hypothetical, with no physiological validation.
