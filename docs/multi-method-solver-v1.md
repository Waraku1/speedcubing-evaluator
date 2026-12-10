# Multi-method Solver v1

The Solver starts in CFOP. Its Full Solve and Partial Solve flows use the existing APIs. CFOP substeps use the center-normalized compatibility adapter. Roux and ZZ have nine versioned, fixed-spatial goals with an explicit registry. The goal identifier, version, frame and settings are serializable worker inputs. Unknown IDs and versions fail before search.

## Goals and move alphabets

A family includes its plain, prime and half tokens. Each allowed token costs one turn. The listed alphabets and depth caps are product choices. Standard has a 2.4 s budget and Deep has a 15 s budget.

| Method and stage | Families or individual tokens | Standard / Deep cap | Entry and terminal conditions |
| --- | --- | ---: | --- |
| Roux First Block | U D R L F B | 11 / 15 | The target L center must be in place because outer turns cannot move it. Solve DL, FL, BL, DFL and DBL exactly. |
| Roux Second Block | U R M Rw | 13 / 18 | First Block is required. Preserve it throughout and solve DR, FR, BR, DFR, DBR and the R center. |
| Roux CMLL | U D R L F B | 13 / 17 | Both blocks are required. Solve and align all four U corners and restore both blocks at the endpoint. Edges and a legal M center phase can remain; a final U turn can appear as AUF. |
| Roux LSE | M U | 18 / 24 | Both blocks, common U corner alignment and a legal M center phase are required. Preserve both blocks throughout and restore every piece and center exactly. |
| ZZ EO | U D R L F B | 10 / 12 | Orient all edges in the declared frame. |
| ZZ EOCross | U D R L F B | 12 / 16 | Orient all edges and solve the four D cross edges exactly. |
| ZZ-F2L | R U L | 12 / 16 | Require EOCross. Solve the chosen slot and restore the cross and previously solved slots at the endpoint. The alphabet preserves EO throughout and permits temporary cross disruption. |
| ZZ OCLL | U D R L, F2 B2 | 13 / 17 | Require EO and complete F2L, including the cross. Restore F2L and orient U corners. Last-layer permutation is unrestricted. |
| ZZ-PLL | U D R L, F2 B2 | 15 / 20 | Require complete F2L, last-layer orientation and target centers. Solve exactly and show a final U turn as AUF when present. |

For reference, CFOP substeps keep U D R L F B with optional M E S in the center-normalized quotient and keep their 13 / 16 depth caps. Their separately enabled wide and rotation variants continue to use the existing physical replay rules.

## Coordinates and replay

CFOP derives its frame from the canonical center-fixed input and works modulo whole-cube orientation. Roux and ZZ use fixed-spatial permutations derived from Cube.js cubie transforms. Physical M preserves the Roux blocks and moves four centers. Native Rw in Second Block permutes the actual two layers. Fixed-frame searches permit no implicit rotations or variants outside their alphabet.

Choose target D and F colors independently of the current centers. With a standard net, the app applies the orientation defined by those colors on a solved reference cube. With a net already in the declared solving frame, it keeps the positions and maps the input color symbols to target symbols. A stage handoff records the exact terminal facelets as an already-held net and preserves the target frame. CFOP's normalized handoff reconstructs a canonical input net for its existing input contract. The scanner can supply ordinary center-fixed nets. Enter movable-center states in their known input basis.

The fixed-frame validator checks all color counts and requires a proper center orientation. It rotates a copy of the stickers to standard centers and applies the existing cubie orientation and parity checks. It also checks that Cube.js round-trips the validated copy. Fixed-frame candidate verification replays exact tokens independently through Cube.js, compares the raw terminal state, and checks required invariants over the entire playback.

The standard ZZ workflow requires target-fixed centers at the entry of every stage. Outer turns cannot restore displaced centers. The Solver checks this in the declared frame and reports a mismatch.

ZZ EO uses Cube.js’s Kociemba-compatible reference order. An edge is oriented when its cubie's first sticker occupies the first facelet of its current edge position. Eleven independent bits determine the twelfth. The definition is relative to the selected solving frame.

## Bounds and comparison

CFOP and fixed-frame goals share bounded IDA* traversal and reverse pattern table construction. Tables project onto selected oriented pieces, an EO vector, a corner-orientation vector or a center coordinate. Multiple acceptable targets use multi-source reverse BFS where needed. Cache identities include coordinate and permutation versions, the unit metric, exact alphabet and pattern targets. Distances combine by maximum. A zero bound still requires an exact terminal check, and search can continue below a relaxed zero. Cancelled or timed-out table construction leaves no partial table in cache.

LSE uses a composite of six-edge permutation rank, five independent flip bits, four U corner phases and four M center phases. Reverse BFS from the exact solved target reaches 184,320 configurations of the 368,640 possible coordinate values. An entry absent from that table has no solution under the LSE alphabet. Fixed-frame pruning combines only adjacent moves of the same family. CFOP retains its established normalized same-axis grammar. A proof covers the selected goal, frame, alphabet and turn metric. Standard and Deep can stop before proving or finding a solution for harder inputs.

After discovery, the optional trade-off pass uses the selected allowance of 0–4 extra turns and archives at most 128 comparable and 12 incomplete candidates. Comparisons share the exact goal, start, frame, alphabet and execution-model identity. Execution summaries analyze actual physical notation. Wide turns without v2.1 evidence remain unknown, and incomparable candidates are still available to play and save. Candidate analyses are experimental. Canonical HCA and DomainDemandV1 retain their existing contracts.

## Library and limits

CFOP records and backups still use `aes.algorithmLibrary.v1`. Roux and ZZ use `aes.methodLibrary.v1` and their own versioned export. Import validates every record and its raw goal replay before writing. Matching imports keep local learning progress. The Library can filter both stores by method and stage. Shared Trainer playback calculates the inverse setup from the stored physical terminal state, including any displaced centers. Existing research exports remain available, and Roux and ZZ support execution-model reanalysis. Research recording for those method stages is deferred.

CMLL is a bounded goal search. The ZZ workflow covers EOCross through two-look last layer. This release covers neither a complete 42-case CMLL catalog nor EOLine, ZBLL, arbitrary full Roux/ZZ solving or cross-method ranking.

## Verified fixtures

Run `pnpm exec tsx scripts/verify-multi-method-solver.ts` for all stages. Pass a stage ID as an argument for a fresh process with that fixture alone. Each fixture starts incomplete and independently verifies the endpoint and playback. Native `Rw'` also solves the Second Block fixture. `R'` solves it while leaving centers `FRDBLU`, which can be passed through the already-complete CMLL stage into LSE.

Each row uses a fresh local process for the first search. Warm searches reuse tables in that process. Timings include preparation and replay verification and vary by hardware and case.

| Stage | Verified algorithm | Shortest turns | Cold Standard ms | Warm Standard ms | Warm Deep ms |
| --- | --- | ---: | ---: | ---: | ---: |
| Roux First Block | `F2 U R B2` | 4 | 139.5 | 4 | 3.5 |
| Roux Second Block | `R'` | 1 | 44.3 | 3.3 | 4.3 |
| CMLL | `R U2 R' U' R U' R'` | 7 | 342.4 | 8.8 | 7.8 |
| LSE | `M2 U' M'` | 3 | 31.7 | 9.6 | 4.8 |
| ZZ EO | `R' F` | 2 | 33.4 | 20.5 | 11.1 |
| EOCross | `R' F'` | 2 | 150.8 | 21.9 | 14.2 |
| ZZ-F2L | `R U' R'` | 3 | 24.2 | 15.2 | 12 |
| OCLL | `R U2 R' U' R U' R'` | 7 | 108.3 | 23.5 | 36 |
| ZZ-PLL | `U' F2 U R' L F2 R L' U F2` | 10 | 358.3 | 211.9 | 158.3 |

In the CMLL fixture followed by H-perm, the same 7-turn candidate still solves and aligns the corners with the edges unsolved. In Second Block with v2.1 and zero extra turns, the archive retains one comparable candidate (`R'`) and one incomplete candidate (`Rw'`). Both independently achieve the goal at the proven one-turn length.

Method references. [Roux](https://www.speedsolving.com/wiki/index.php/Roux_method) · [ZZ](https://www.speedsolving.com/wiki/index.php/ZZ_method) · [EO](https://www.speedsolving.com/wiki/index.php/EO) · [Kociemba cubie orientation](https://www.kociemba.org/math/cubielevel.htm)
