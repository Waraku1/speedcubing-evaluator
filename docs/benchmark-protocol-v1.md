# AES-07B benchmark protocol

## Source and population

The benchmark executes the unmodified solver and execution models from AES-07A commit `fc85fd7310ab9994e019ef32f5fba31de35213f8`. The run guard checks the source and dependency lock. No production resource is required.

The primary dataset has 24 distinct legal, incomplete D/F cases per stage, split into eight per generation stratum. The twelve stages are CFOP F2L, OLL and PLL, Roux First Block, Second Block, CMLL and LSE, plus ZZ EO, EOCross, ZZ-F2L, OCLL and ZZ-PLL. Both F2L stages target FR and preserve previously solved slots according to the existing stage contracts. Four supplementary cases exercise FL or non-default frames.

The generator uses xorshift32 with unsigned 32-bit state, initialized to decimal `20261209`. Each draw applies XOR shifts left 13, unsigned right 17 and left 5, then converts the result to unsigned. To sample an integer in `[0,n)`, discard values at or above `floor(2^32/n)*n` and then take the remainder modulo `n`. There is a single draw stream. Generation order is the stage list above, then near-goal, intermediate and complex, then sequential accepted case IDs. The exact ordered token and macro pools and draw counts are frozen in the manifest. For macro recipes, sample an initial top-layer offset and a top-layer offset after each macro from the ordered pool of identity, U, U′, U2. Concatenate the sampled words without simplification. Ordinary recipes independently sample from the ordered move pool, including adjacent repetitions.

Replay each proposal with Cube.js from solved. CFOP inputs are upright-normalized and keep the existing slice-enabled alphabet for search. Fixed-frame inputs preserve physical center positions. In a non-default spatial frame, relabel solved-relative colors by that target frame. Reject illegal inputs, unmet prerequisites, already-complete goals and exact facelet duplicates within a stage across all strata. Stop with an error if a stratum cannot reach eight cases in 10,000 attempts. Generator settings and rejection totals are in the manifest. Generation depth counts sampled moves or macros and does not assert shortest distance. Macro pools construct late-stage states with eligible entry conditions and are checked by the registry. No search performance feeds back into selection.

The generator emits UTF-8 JSONL with one object per line and one final LF. It regenerates twice and checks byte equality. Verify all three frozen SHA-256 files against `data/SHA256SUMS` before search. Multi-objective eligibility is the first two accepted IDs in every stage and stratum. Cold eligibility is the first accepted ID. Both selections are written before search.

## Measurements

- **A** runs existing Shortest Search at the Standard 2,400 ms and Deep 15,000 ms settings on all 288 cases. It retains the existing per-stage depth limits and disables CFOP wide and rotation variants. A null comparison model means the strategy does not optimize a comparison vector.
- **B** crosses the Legacy Reference Model and default Evidence-grounded Execution Model v2.1 with extra-turn allowances zero and two. The same 72 cases use Standard mode. Legacy experimental slice estimates are disabled. The exact v2.1 profile is recorded.
- **Cold** runs Standard shortest search on 36 designated cases, each in a fresh Node process. Primary A/B pattern tables are prewarmed outside the timers on the solved reference state using the applicable pattern shapes and alphabets. Cold process wall time includes startup, import, search, replay verification, serialization and exit. Engine time combines pattern-table preparation, search and candidate analysis. These APIs expose no exact split. Proof and first verified candidate timestamps are only emitted for observed progress snapshots. The first candidate witness is independently checked after the search.
- **C** freezes the independently verified physical algorithms returned by completed A/B searches, deduplicated by complete goal context and exact notation. It runs the Legacy, Stateful v1, Evidence-grounded v2 and v2.1 models on that same set, using default starting profiles. It retains per-occurrence technique availability, channel known/unknown counts, unsupported tokens and measured simulator time. Legacy reports no channel observations for an algorithm it cannot analyze. Legacy per-token support still records the individual tokens it recognizes. The coverage manifest binds the corpus to the raw search snapshot.
- **Browser** runs the four existing product examples in fresh Chromium contexts at 1440 × 900. Each wait measures time from an automated action until its expected UI state becomes observable. Homepage and example timing are separate. Solver navigation before example selection is outside both measurements. Timings are not assessments of first-time human usability.

Primary searches execute sequentially. The full command prioritizes paired A measurements on the B subset, then B, cold and the supplementary cases, then remaining A measurements. This order is fixed and never takes prior solve outcomes as input.

## Verification and analysis

Every candidate is replayed from the solving frame through Cube.js using its exact notation. Verification checks physical facelets after each action, legal alphabets, all reported move counts, and intermediate Roux preservation where required. The verifier expresses terminal goals using cubie permutation and orientation, independently of the engine's goal predicates and PDB. CFOP verification compares the upright quotient at the endpoint. Both failures and incomplete vectors remain in the raw records.

The oracle uses breadth-first traversal of explicit Cube.js transitions with a separate cubie-based predicate, normalizing Cube.js successor states in CFOP. It visits depth at most four and at most 100,000 unique states. An unresolved oracle observation does not certify or contradict a production certificate. The designated two near-goal cases per stage are selected by ID. Supplementary one-turn PLL fixtures exercise stages whose macro-generated cases exceed the shallow budget. An FL case extends the independent CFOP F2L check. This does not independently prove the main dataset's certificates.

Dominance is recomputed with plain component-wise comparison using nine-decimal normalization. Complete vectors must share the same goal, state, frame, alphabet, coordinate, policy and model identity within a search. Missing vectors stay outside the comparison. The tally is for the retained set. Longer alternatives require a certified shortest length and at least one complete vector. Rates use both that eligible denominator and all observed B cases. Paired tables compare the intersection of cases measured for both configurations and show planned pairs separately. Differences in retained algorithms describe bounded search outcomes rather than global Pareto completeness.

Median uses the arithmetic mean of the middle two observations for even samples. P95 is nearest rank, the observation at one-based index `ceil(0.95*n)` after sorting. Observed timeout and failure timings remain in the overall distribution. Successful-only timings are in separate fields. Planned counts, completed counts and denominators accompany rates. Pooled candidate vector coverage is distinct from the median of within-case rates. These constructed states are not an independent population sample, and execution-model coverage is not prediction accuracy.

## Reproduce and resume

From the repository root with the locked dependencies installed:

```sh
pnpm exec tsx benchmark/aes-v1/dataset.ts
(cd benchmark/aes-v1/data && sha256sum -c SHA256SUMS)
pnpm exec tsx benchmark/aes-v1/run.ts pilot
pnpm exec tsx benchmark/aes-v1/run.ts full
pnpm exec tsx benchmark/aes-v1/run.ts oracle
pnpm exec tsx benchmark/aes-v1/oracle-supplement.ts
pnpm exec tsx benchmark/aes-v1/coverage.ts
MPLCONFIGDIR=/tmp/aes-matplotlib python benchmark/aes-v1/aggregate.py --charts
python benchmark/aes-v1/report.py
```

Each completed search is appended as one line. Resume with the same `full` command. It verifies source, dataset, configuration, lock and runtime identities and skips completed keys. A lock prevents simultaneous writers. SIGINT or SIGTERM requests a stop after the current record. If the host kills the process, verify the prior runner is gone before removing the stale lock. Preserve the raw file and remove only a trailing unterminated partial line before resuming. The pilot is isolated in `benchmark/aes-v1/pilot`. The published observations are tracked. To run from scratch, use a disposable checkout of this branch and move the published archives aside before running the commands above.

```sh
archive=$(mktemp -d)
mv benchmark/aes-v1/pilot benchmark/aes-v1/results "$archive"/
```

Regenerate the reports from a stable snapshot after stopping the runner.

For browser timings, build with `pnpm build`, start with `pnpm start`, and on the isolated local environment run `pnpm exec tsx benchmark/aes-v1/browser.ts http://127.0.0.1:3000`. Set `CHROMIUM_PATH` only if the executable lives elsewhere. Run browser and coverage analysis after the timed engine searches.
