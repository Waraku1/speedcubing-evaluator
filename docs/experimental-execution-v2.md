# Evidence-grounded Execution Model v2

The evidence-grounded-execution-v2 model is an opt-in, uncalibrated experimental simulator. Its instructional-techniques-v2 catalog and instructional-text-modeled-transitions-v2 policy are independent of Stateful v1 and the Legacy Reference Model. Documentation v1 remains the canonical HCA SSOT. Human State remains the sole canonical evaluation target and the production evaluator still ends at DomainDemandV1. Experimental results create no canonical semantic artifacts.

## Sources and coverage

The machine-readable [evidence registry](../src/lib/experimental-execution/v2/evidence.ts) links 15 section-level claims to the catalog and starting-posture policy. The sources are instructional text, reviewed for the described direction, digits, order, and support where stated. Video frames were not inspected. VIDEO_OBSERVED is reserved for future timestamped frame evidence.

| Source | Scope used |
| --- | --- |
| [CV-BASIC](https://cubevoyage.net/how-to-solve/intermediate/correct-solving-style/) | Four claims support the left-hand U-prime trigger example, index/middle U2 with ring support, M-prime hand alternatives, and F/F-prime trigger and release cues. |
| [CV-ADVANCED](https://cubevoyage.net/how-to-solve/advanced/advancedfingertricks/) | Ten claims support U/U-prime push and pull directions, ring and thumb alternatives, both U2 patterns, D/D-prime and D2, ring M/M-prime, M2 variants and restrictions, and front-layer alternatives. |
| [JPERM-FINGERTRICKS](https://www.jperm.net/3x3/fingertricks) | One claim supports optional initial front-thumb contacts from the OLL text. Individual drive assignments are outside this claim's scope. |

The [catalog](../src/lib/experimental-execution/v2/catalog.ts) models 33 techniques across 11 exact tokens: U/U′/U2, D/D′/D2, M/M′/M2, and F/F′. The other 43 tokens remain physically replayable. They have no v2 hand technique, including R/L/B families, F2, E/S, wide turns, and whole-cube rotations. For the whole-cube tokens, the REORIENT event carries geometry only.

SOURCE_DESCRIBED marks the text's claims. DERIVED_GEOMETRY marks facts such as rotation magnitude. MODEL_ASSUMPTION marks abstract grip/context changes, modeled grouping, and assignments the text leaves open. UNKNOWN marks incomplete fields. Examples include unspecified post-action contact and duration, the inferred index on the basic right F trigger, the modeled right hand of same-hand M2, and the modeled left-first order for bilateral M2. The registry carries each claim's limitations.

## State and primitives

Verified Cube.js replay supplies the mathematical tokens and the physical centers in the selected frame. Each primitive records its parent token, selected technique, fields with provenance, and immutable before/after states. DRIVE can contain several digits in one modeled co-drive. Sequential drives remain distinct, including index then middle on U2. The continuous index U2 is one two-quarter-unit event. Two quarter drives have the direction of the parent token. The simulator checks the summed turn units and uses the verified token boundary for geometry, with no invented intermediate cube states. Wide tokens remain whole mathematical actions.

The ten digits track role, contact, availability, and support independently. Contact regions are cube faces and explicit release, with unknown for unspecified locations. The optional front-thumb posture establishes just those two contacts. A support role and drive role can coexist when constraints permit. Known blocked digits cannot drive, and a conflicting known blocked contact cannot be replaced without release. The U2 ring supports while the middle is explicitly released before driving. Same-hand ring/middle M2 reserves the index as a support. Bilateral M2 reserves the middle fingers while leaving their contacts and support unknown. The modeled context change may release these reservations. Unsupported techniques invalidate hand-state certainty while retaining verified geometry.

CONTACT sets a declared finger and face. RELEASE records a described departure, including unknown digit-level changes for the whole-hand F-prime release. STABILIZE establishes an explicitly described support or restriction. REPOSITION declares a preparation event and, at a modeled context switch, the new abstract grip. REORIENT records known whole-cube geometry.

## Observations and comparison

- **Drive Engagements** count participating digits per DRIVE. A digit driving twice counts twice. A single modeled co-drive counts each participating digit once.
- **Grip Changes** count explicit changes between known modeled grip contexts. An entry from an unknown context has an unknown change count.
- **Rotation Magnitude** counts explicit x/y/z angles in 90° units from notation and replay, including on otherwise unsupported turns.
- **Preparation Events** count declared reposition events in the model. Text describing preparation without an exact count, such as the index-continuation U2 caveat, leaves this channel incomplete.
- **Contact Changes** count supplementary changes with known prior and resulting contacts at explicit contact/release events. Absent or unresolved contact evidence yields unknown.

Counts and coverage aggregate per channel. An incomplete channel has a null total, even when some individual events are known. Model assumptions and source-supported participation can coexist in the same channel. These are event-model observations, with no calibration for force, fatigue, time, or physiological load.

The beam expands compatible techniques over a fixed verified mathematical sequence. Width four limits computation. Complete coverage precedes numerical order. Among complete paths, it uses non-dominance then deterministic lexicographic tie-breaking. It retains a distinct continuation form where available, then distinct latest techniques and carried states. Matching cube states do not trigger pruning. Alternatives are bounded examples.

Algorithm search scores one primary trace per physical candidate. Only complete vectors of normalized turns and the four main observations enter Pareto comparison, scoped to identical model, policy, starting profile, and solving frame. Detailed traces are computed when selected. Model calculation counts against the worker's existing budgets. Shortest-turn certificates retain their mathematical scope. Local v2 research records and exports are versioned separately. Existing Library, Trainer, and v1 research data retain their definitions.

## Reproducible fixture and validation

With right preference, abstract-neutral start, and D/F solving frame, replay from the solved cube using the H-perm `M2 U M2 U2 M2 U M2`. Techniques below are listed in token order. The observation columns are Drive, Grip, Rotation, Preparation, and Contact.

| Trace | Technique IDs, in order | Observations |
| --- | --- | --- |
| Primary | m2-little-ring / u-right-index-thumb-top / m2-little-ring / u2-right-double / m2-little-ring / u-right-index-thumb-top / m2-little-ring | 12, 7, 0, 7, unknown |
| Alternative 1 | m2-little-ring / u-right-index-thumb-top / m2-little-ring / u2-index-continuation / m2-little-ring / u-right-hand-push / m2-little-ring | 13, 7, 0, unknown, unknown |
| Alternative 2 | m2-little-ring / u-right-index-thumb-top / m2-little-ring / u2-right-double / m2-little-ring / u-right-index-thumb-top / m2-ring-middle | 12, 7, 0, 7, unknown |
| Alternative 3 | m2-little-ring / u-right-index-thumb-top / m2-little-ring / u2-right-double / m2-little-ring / u-right-index-thumb-top / m2-bilateral-ring | 12, 7, 0, 7, unknown |

Future held-out validation needs synchronized move logs and independent annotated video with timestamped finger/contact visibility. Use annotation agreement and per-channel coverage before comparing predictions. Test competing techniques and mirrored sequences on participants and algorithms absent from the instructional catalog construction. No prediction accuracy or biomechanical validation has been measured.
