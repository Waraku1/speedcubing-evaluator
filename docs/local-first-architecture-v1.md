# AES-09L local-first architecture

AES-09L starts at AES-08 commit `83ee6704c9623b57c8d5f60b0f184c3cf71e4cc4`. The production API contracts and existing account storage remain available. The browser is the default compute and personal-library backend.

## Computation

| Surface | Browser execution | Server dependency |
| --- | --- | --- |
| Solver Full Solve and alternatives | Dedicated CFOP Worker using the existing verified services, exact phase and slot arrays, and original preference order after completion | The two HTTP endpoints remain for compatibility. Failure may fall back to a single **local** solve. |
| Solver Partial Solve | Same Worker with the selected endpoint goal and independent replay of the bounded phase prefix | The canonical HTTP endpoint remains available to existing clients. |
| Solver substeps and Roux/ZZ | Existing cooperative search in a reusable goal Worker | None for search. |
| Evaluate and the associated CFOP panel | Dedicated Evaluate and CFOP Workers | Users can explicitly send the input to Evaluate compatibility mode. |
| Account records, site delivery | Existing authenticated owner-scoped reads and explicit writes, with optional local copy | Next.js delivery, account authentication and existing Neon-backed storage still run on the server. |

The Evaluate Worker loads pinned Cube.js 1.3.2, initializes tables on its first unsolved cube, and independently verifies the exact moves using the existing sticker permutation engine. It calls the same atomic Demand-stop computation and trace builder. SHA-256 uses the pinned browser-compatible @noble/hashes implementation with UTF-8 bytes. Input identities are byte-for-byte equal to Node crypto. Browser solver-run identities encode a browser execution configuration. The browser document carries the compiled build revision, a browser request identity and its original typed DomainDemandV1. A local snapshot and an account snapshot are separate records. Compatibility mode is opt-in for each loaded workbench. No failure triggers an automatic compute API retry.

Full solves stream verified candidates while alternatives are generated. Until a visitor interacts with playback, the completed archive selects the lowest HTM, then QTM, then exact notation identity. Interacting with a candidate pins it through later updates. Partial playback, CFOP phases and case recognition reuse the AES-08 contracts. Generalized and CFOP substep searches send real verified candidates, elapsed time, explored depth and proof status. They use the same physical checks and shortest-proof scope. The selected playback can remain visible if the final bounded archive drops that candidate.

## Duration, cancellation and resources

Product defaults are Quick 2,400 ms, Standard 6,000 ms, Deep 30,000 ms, Extended 120,000 ms and a custom 1–120 second duration. Standard is the initial preference. The preference is stored in this browser. Depth mode remains a separate choice with the existing stage limits. Extra turns, move alphabets, goal predicates and archive capacities retain their previous bounds. The benchmark entry points still default to the legacy 2,400/15,000 ms configurations. The frozen AES-07B evidence describes its original source.

Complete solve and Evaluate cancellation terminate their running workers and reject obsolete replies. CFOP retains candidates already streamed. Goal Workers yield between traversal batches through a MessageChannel and accept a cancellation request at a batch boundary. They return the retained archive when they acknowledge the request. If the worker does not respond within 300 ms of foreground cancellation, it is terminated and the latest verified snapshot is retained. Worker message identities guard against obsolete responses. An additional search starts a new traversal. Reuse of a warm pattern table does not resume a previous search.

Each worker family admits one active computation in the tab and disposes its idle worker after 90 seconds. Route-owned goal workers also dispose on unmount. Full solve and Evaluate have a 120-second safety deadline. Browser scheduling, limited memory, storage quotas, thermal throttling and battery costs can be significant on slow or mobile devices. Background tabs can be suspended by the browser or OS. No durable completion or automatic recovery is promised in that situation.

## IndexedDB and backup

Database `aes-local-library` version 1 uses the `library` object store and the `snapshot-v1` key. The snapshot contains both legacy validated algorithm collections and their training progress, typed complete and partial solutions, canonical evaluation documents, metadata and optional search summaries. Model profile identity is retained alongside new algorithm saves. Complete solutions key on physical input, goal, exact move notation and segmented context. Analysis keys bind the artifact and origin. Metadata includes name, notes, favorite status and multiple tags. Algorithms and records can be filtered by method, stage, type and tags.

The first transaction validates both legacy localStorage libraries and writes the IndexedDB snapshot atomically. If validation or the write fails, the original storage remains available for recovery. Subsequent opens read the existing snapshot and never replay the migration. Original localStorage data is retained. Existing research observation exports remain separate. Read-modify-write transactions serialize across tabs. BroadcastChannel refreshes other open Library views, with focus refresh as a fallback. A quota or transaction failure is surfaced in the Library.

The versioned `AES_LOCAL_LIBRARY` backup validates both algorithm formats, exact replay and the analysis envelope before writing anything. It adds new identities and keeps existing records, tags and progress on conflict. Optional search history defaults off, retains at most 50 outcome summaries, and stores no cube states or transient candidates. Clearing search history leaves explicitly saved records intact. Export before clearing site data or changing browsers. Browser storage can be evicted or blocked.

Cloud analysis and procedure details offer an explicit copy into the browser Library. Copying preserves the original account record and optional stored CFOP snapshot. There is no automatic synchronization or cloud telemetry. No production migration, credential change or deployment is needed. Loading the application and its lazy assets still requires the site. Offline and fully static operation were outside this release.

## Targeted reproduction

Run the existing production build for this revision on port 3000 and a separate production build for the exact AES-08 baseline on port 3001. Start both without production database credentials. On Linux, pass the baseline Next.js PID to collect its resident memory. Run:

```sh
pnpm exec tsx scripts/compare-local-computation.ts http://127.0.0.1:3000 http://127.0.0.1:3001 BASELINE_PID /usr/bin/chromium
```

The comparison uses two nontrivial frozen-in-script fixtures, independently replays every result, compares candidate order and cube identities, and records the first observable verified candidate, wall time, and runtime and hardware identity. Server endpoints return their archive together. Browser workers can stream the first CFOP candidate before completion. The second invocation per fixture reuses the warm worker. An Evaluate cache hit is recorded explicitly. The comparison does not run the 900-search benchmark.

## Measured results

AES-09L build `75c36d1f90603bae060a1b75b2647ab3490fe113` was measured against AES-08 build `83ee6704c9623b57c8d5f60b0f184c3cf71e4cc4`. Both were Webpack production builds on an Intel Xeon Platinum 8573C cloud host with 2 logical CPUs available to the process and 9.73 GiB reported memory. The run used Linux x64 6.18.64, Node.js 24.22.3, and headless Chromium 156.0.8078.79. The browser started a fresh worker per fixture and repeated the same input in that worker. The baseline server started fresh once and retained initialized engines across fixtures.

| Fixture and job | Browser fresh first / total (ms) | Browser repeat first / total (ms) | AES-08 server first input / repeat (ms) |
| --- | ---: | ---: | ---: |
| `R U2 F2 U' F L2 F' R U2` CFOP | 804 / 1,111 | 100 / 376 | 1,430 / 523 |
| Same fixture, Evaluate | 2,479 / 2,479 | 19 / 19 | 1,976 / 12 |
| `F2 U' L' D B2 U R2` CFOP | 618 / 1,236 | 122 / 672 | 384 / 343 |
| Same fixture, Evaluate | 2,377 / 2,377 | 12 / 12 | 40 / 9 |

Browser Cube.js initialization took 2,277 and 2,152 ms. A separate Node process initialized the same Cube.js version in 2,017 ms. The warm Evaluate repeats hit each engine's solution cache. CFOP table initialization is included in the first results. The two APIs do not expose CFOP initialization time or node traversal throughput for these jobs.

Both implementations returned the same four CFOP candidates in the same order per fixture and the same single Evaluate solution. Independent replay reached the solved state on every path, and input state IDs matched. These complete-solution routes verify replay and make no shortest-path claim. The browser made zero API calls across the eight runs. AES-08 received eight computation HTTP calls. These public computation handlers have no database access, and the local comparison made no persistence requests.

The measured Chromium main-page JavaScript heap was roughly 6.4–9.1 MiB, and the maximum observed animation frame gap during each measurement was 16.7–100 ms. The Chromium heap metric excludes workers. Baseline Next.js process RSS snapshots ranged from roughly 156 to 338 MiB. RSS and main-page heap have different scopes. These are single observations on one isolated cloud machine. Physical Mac and mobile performance remain unmeasured. [Raw fixture observations](local-first/targeted-comparison-v1.json)

## Acceptance

The Webpack production build, type-check, targeted ESLint and frozen research evidence check passed. The focused suite passed 93 unit and integration tests covering solver and identity parity, independent replay, all 54 playback tokens, canonical Demand, API contracts and mocked owner-scoped storage.

Five production-build Chromium checks covered guest Full and Partial Solve, CFOP substeps and verified playback across slice, wide and rotation notation, Roux and ZZ proof labels, local Evaluate and the explicit API opt-in, trainer progress, legacy migration, metadata in two tabs, reload persistence, backup restore with conflicts, clearing optional history and guest cloud access boundaries. The local cases intercepted zero computation and cloud-persistence requests. The compatibility case made one explicit Evaluate POST. Extended search ran in one Worker and retained its selected playback after a tab switch, language change and cancellation. Headless Chromium kept the first tab in the visible lifecycle state during the switch. Background suspension on a physical device remains unverified.
