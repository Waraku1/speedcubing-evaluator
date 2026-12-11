# AES-07B benchmark results

Source commit `fc85fd7310ab9994e019ef32f5fba31de35213f8`. Dataset SHA-256 `773709d0bf1329796f21b9688723d8a054cc5f3a8c3e29dff47964da66836828`. Configuration SHA-256 `2e5287fdd615cbf2a89acd48d203e92a745a87c3bdd6dac9299952dfcf89da24`.

**900/900 designated searches completed**. Completed supplementary searches 4/4. Each fraction below uses observed rows unless a planned denominator is shown.

Node v24.22.3, linux 6.18.64 (x64), INTEL(R) XEON(R) PLATINUM 8573C, 3 reported logical CPUs, 10,452,434,944 reported memory bytes. Searches ran sequentially. Runtime describes this environment and corpus.

## Search results

| Configuration | Completed / planned | Verified | Certified | Timed out | Median / P95 / max ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| A-standard | 288/288 | 274 | 253 | 47 | 11.8 / 2,400.0 / 2,404.5 |
| A-deep | 288/288 | 278 | 267 | 35 | 11.4 / 15,000.0 / 15,002.9 |
| cold-standard | 36/36 | 33 | 30 | 6 | 143.7 / 2,400.4 / 2,400.6 |
| B-legacy-0 | 72/72 | 66 | 61 | 13 | 13.5 / 2,400.0 / 2,400.3 |
| B-legacy-2 | 72/72 | 66 | 61 | 26 | 107.9 / 2,400.1 / 2,405.4 |
| B-v2.1-0 | 72/72 | 66 | 61 | 13 | 17.6 / 2,400.0 / 2,401.1 |
| B-v2.1-2 | 72/72 | 66 | 61 | 34 | 1,193.8 / 2,401.8 / 2,410.2 |

## Shortest search by stage

| Stage | Standard verified / observed | Standard proved | Deep verified / observed | Deep proved | Standard / Deep median ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| cfop / f2l | 24/24 | 24 | 24/24 | 24 | 17.6 / 15.7 |
| cfop / oll | 24/24 | 13 | 24/24 | 20 | 2,400.0 / 15,000.0 |
| cfop / pll | 24/24 | 14 | 24/24 | 17 | 2,400.0 / 9,541.7 |
| roux / first-block | 24/24 | 24 | 24/24 | 24 | 2.2 / 2.3 |
| roux / second-block | 24/24 | 24 | 24/24 | 24 | 1.6 / 1.5 |
| roux / cmll | 16/24 | 16 | 19/24 | 19 | 689.3 / 691.4 |
| roux / lse | 24/24 | 24 | 24/24 | 24 | 2.6 / 2.6 |
| zz / eo | 24/24 | 24 | 24/24 | 24 | 10.1 / 10.0 |
| zz / eocross | 24/24 | 24 | 24/24 | 24 | 11.9 / 11.6 |
| zz / zz-f2l | 24/24 | 24 | 24/24 | 24 | 7.9 / 7.6 |
| zz / ocll | 23/24 | 23 | 24/24 | 24 | 36.0 / 35.5 |
| zz / zz-pll | 19/24 | 19 | 19/24 | 19 | 452.7 / 457.0 |

Among **288/288** observed Standard/Deep pairs, both succeeded for **274**, Standard only **0**, Deep only **4**, and neither **10**. Median paired Deep minus Standard elapsed time was **0.1 ms**.

Cold/Standard has **36/36** pairs. Median warm minus cold engine time was **-49.2 ms**. Process wall time is available separately in the cold records.

## Multi-objective exploration

| Configuration | Comparable / total retained candidates | Longer / eligible cases | Longer / all observed cases |
| --- | ---: | ---: | ---: |
| B-legacy-0 | 138/165 | 0/49 | 0/72 |
| B-legacy-2 | 2163/2404 | 18/52 | 18/72 |
| B-v2.1-0 | 70/191 | 0/39 | 0/72 |
| B-v2.1-2 | 1028/1550 | 16/52 | 16/72 |

An eligible case has both a shortest certificate and at least one complete vector. The summary table includes observed differences from the certified shortest length.

| Matched allowance comparison | Matched cases | +2 adds a verified algorithm | Same verified set | Longer at +2 only |
| --- | ---: | ---: | ---: | ---: |
| legacy | 72 | 58 | 13 | 18 |
| v2.1 | 72 | 58 | 13 | 16 |

## Execution-model coverage

| Model | Complete / shared algorithms | Modeled / token observations | Median analysis ms |
| --- | ---: | ---: | ---: |
| legacy-reference | 3119/3928 | 29342/30830 | 0.017 |
| stateful-execution-v1 | 1257/3928 | 23864/30830 | 0.029 |
| evidence-grounded-execution-v2 | 123/3928 | 14253/30830 | 0.786 |
| evidence-grounded-execution-v2.1 | 1589/3928 | 26095/30830 | 1.443 |

Independent replay checked **6,258** returned candidates across designated and supplementary searches. Invalid candidates **0**. Retained-set dominance disagreements **0**.

Shallow oracle attempts **29**, matching shortest certificates **18**, disagreements **0**, and unresolved oracle distances **11**. An unresolved result or a missing production certificate does not count as agreement.

## Browser workflow

Chromium 156.0.8078.79, viewport 1440 × 900. Each number is one automated wall-clock observation in milliseconds.

| Example | Homepage | Example load | Search | Select | Playback | Save | Library |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| beyond-shortest | 985.6 | 105.3 | 1,269.6 | 72.0 | 52.5 | 78.2 | 109.1 |
| human-execution | 686.7 | 164.1 | 2,520.7 | 72.1 | 82.3 | 107.9 | 116.4 |
| roux-lse | 578.5 | 81.7 | 178.3 | 51.6 | 54.5 | 82.6 | 96.6 |
| zz-eocross | 648.1 | 108.2 | 323.6 | 60.0 | 38.3 | 88.0 | 102.1 |

## Evidence and limits

Discovery, certificates and statistical summaries refer to the frozen constructed dataset and the retained archives. The certified length applies to the configured stage and move grammar. The shallow oracle exercises bounded fixtures. Experimental model coverage measures availability of observations. Automated browser measurements exclude physical camera testing.

[Shortest-search chart](../benchmark/aes-v1/results/shortest.svg) · [Multi-objective chart](../benchmark/aes-v1/results/multi-objective.svg) · [Execution coverage chart](../benchmark/aes-v1/results/coverage.svg)

[Protocol](benchmark-protocol-v1.md) · [Raw records and CSV tables](../benchmark/aes-v1/results) · [Frozen dataset and hashes](../benchmark/aes-v1/data)
