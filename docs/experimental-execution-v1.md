# Stateful Execution Model v1

`stateful-execution-v1` is an opt-in, uncalibrated research simulator. Documentation v1 remains the sole source of truth for HCA. Human State is its only canonical evaluation target, in the flow Human State → Transition → Demand → Entropy → Interpretation → Evaluation. The production path ends at DomainDemandV1. This simulator creates neither canonical artifacts nor Entropy, Interpretation, or Evaluation semantics. RFC-DE-001 provides no authorization for canonical entropy mathematics. Any proposed canonical adoption requires independent evidence and the established RFC → ADR → Specification process.

## Inputs and state

The model consumes exact physical tokens and a verified Cube.js playback, including all 54 AES-03 tokens. For each step it reads the six physical centers (URFDLB positions), translated through the selected solving frame to original colors. Cube.js supplies geometry and frame changes. The simulator supplies every proposed technique, grip, availability, readiness, and preparation assumption below. Technique choices never change cube playback.

The profile records the model, `abstract-techniques-v1` catalog, `reuse-compatible-grip-v1` selection policy, `explicit-events-per-channel-v1` observation policy, hand preference, and initial grip. The initial grip, availability and readiness are declared assumptions. An anchor reserves that side's thumb for support. The other modeled digits are available. Acting digits are marked on the resulting grip where they are not reserved for support. Initial frame and physical orientation are separate. Each immutable transition records before, after, technique, events, and per-channel observations. Unsupported actions set grip, availability, readiness, and prior technique context to unknown while physical orientation remains known from playback.

## Catalog hypotheses

Each family applies its rule to the plain, prime, and half-turn token. These are newly proposed implementation hypotheses. The catalog has no anatomical or biomechanical measurement source.

| Family | Proposed technique and preparation |
| --- | --- |
| U | Right index from left anchor, or left index from right anchor. Grip reused. |
| R | Right thumb and middle from left anchor, or left index assist from right anchor. Grip reused. |
| F | Right or left index from front-ready. Entering front-ready requires preparation. The action settles into the opposite-side anchor. |
| L | Left thumb and middle from right anchor. Grip reused. |
| M | Right middle from left anchor. Grip reused, including when physical centers change. |
| Rw, Lw | Independent right or left index and middle wide action. Entering wide-support requires preparation. The action settles into the opposite-side anchor. |
| x, y | Both index fingers modeled from rotation-support. Entering rotation-support requires preparation. The action settles into neutral. |
| z | Same abstract rotation support and preparation. Participating fingers are unknown. |
| D, B, E, S, Uw, Dw, Fw, Bw | No technique. Verified cube replay and explicit rotation magnitude remain available. |

The catalog defines 13 techniques across 30 tokens. Starting from a known grip, 27 tokens have all channels modeled, 3 have unknown finger participation, and 24 have no technique. Coverage can decrease when an action follows an unknown grip. A compatible current grip and available fingers take priority, followed by configured hand preference, previous hand, then catalog order. This deterministic policy selects one hypothetical path.

## Observations and comparison

- **Finger Engagements** count one event per named participating digit per action. Suffixes do not multiply participation.
- **Grip Changes** count explicit changes into the required grip and from the required to the resulting grip. An unchanged compatible grip produces no event.
- **Rotation Magnitude** counts explicit x/y/z notation in 90° units. Wide or slice actions can change the physical centers without contributing an explicit rotation event.
- **Preparation Breaks** count catalog-declared preparation when entering a different required grip. An unknown entry grip makes entry-dependent preparation and grip changes unknown.

Channel totals are available only when every action has a value in that channel. Unknown channels have null values. Repeated valid transitions count independently without accumulating unbounded state variables. Modeled counts are labeled `MODEL_ASSUMPTION` and have no calibrated relationship to fatigue, force, speed, physiology, or cognitive uncertainty.

Pareto comparison minimizes normalized turns and the four event totals. It requires an identical model, profile, observation policy, initial-grip assumption and solving frame. Proofs apply only to normalized turn count. Each result is bounded by the search grammar, search budget, extra turns and archive size. Legacy estimates retain their existing definitions. Local research observations are exported separately from Library backups. Notes and entered times are `SELF_REPORTED`, user-entered directly observed counts are `OBSERVED`, and omitted values are `UNKNOWN`. The simulator does not consume these records or Trainer times.

## First validation gate

Collect synchronized video and move timestamps for repeated mirrored U/R/F sequences and Sune, with each declared starting grip. Ask two independent annotators to label the visible acting fingers, grip changes and preparation breaks, mark obscured events unknown, and report agreement and coverage by technique and suffix. Compare annotations against preregistered predictions, including grip reuse and the single participation event per U2 assumption. Disagreement should narrow coverage or falsify the relevant catalog hypothesis. Calibration requires independent out-of-sample data and separately defined evidence, beyond times or Trainer bests.

## Reproducible example

Replay Sune `R U R' U R U2 R'` in the D/F solving frame with right-hand preference. A neutral start enters left anchor on the first R, uses `r-right-drive` and `u-right-flick`, and remains left-anchored. The event vector is [11 engagements, 1 grip change, 0 rotation units, 0 preparation breaks]. A right-anchor start reuses that grip with `r-left-assist` and `u-left-flick` at every step. Its vector is [7, 0, 0, 0]. Both traces have full modeled coverage and identical physical cube playback. Each profile can yield a comparable vector within its own comparison set.
