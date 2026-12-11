"""Export or verify the pinned AES-07B/07C evidence archive."""

import argparse
from hashlib import sha256
import json
from pathlib import Path
import subprocess
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
BASELINE = "46ca921c598bed1f13773d77776566e111a0fb12"
MEASURED = "fc85fd7310ab9994e019ef32f5fba31de35213f8"
ARTIFACT = "c2bba6d04a4d1bb08ff5aa36bb20537d578973e9"
DATASET = "773709d0bf1329796f21b9688723d8a054cc5f3a8c3e29dff47964da66836828"
CONFIGURATION = "2e5287fdd615cbf2a89acd48d203e92a745a87c3bdd6dac9299952dfcf89da24"
ARCHIVE_NAME = "AES_Research_Evidence_07BC.zip"
MANIFEST_NAME = "MANIFEST.json"
BENCHMARK = "benchmark/aes-v1"
BENCHMARK_PATHS = (BENCHMARK, "docs/benchmark-protocol-v1.md", "docs/benchmark-results-v1.md")
EVIDENCE_PATHS = (
    *BENCHMARK_PATHS,
    "LICENSE",
    "docs/competition-demo-v1.md",
    "docs/experimental-execution-v1.md",
    "docs/experimental-execution-v2.md",
    "docs/experimental-execution-v2.1.md",
    "docs/multi-method-solver-v1.md",
    "docs/product-experience-v1.md",
    "docs/product-experience/screenshots",
    "docs/research-presentation/screenshots",
    "scripts/generate-research-evidence.py",
    "src/app/demo/page.tsx",
    "src/app/research",
    "src/components/research",
    "src/lib/evaluator/demand/SourceEvidence.ts",
    "src/lib/evaluator/evidence/EvaluationEvidence.ts",
    "src/lib/experimental-execution/v2/evidence.ts",
    "src/lib/experimental-execution/v2_1/evidence.ts",
    "src/lib/goal-search/registry.ts",
    "src/lib/research",
    "src/lib/ui/solverExamples.ts",
)

README = f"""# AES Research Evidence 07B and 07C

This archive preserves versioned evidence from AES, the Algorithm Evaluator for Speedcubing.

- Presentation baseline: `{BASELINE}`
- Measured solver and execution model source: `{MEASURED}`
- Benchmark artifact commit: `{ARTIFACT}`
- Frozen dataset SHA-256: `{DATASET}`
- Configuration SHA-256: `{CONFIGURATION}`

## Inspect and reproduce

`MANIFEST.json` records the byte size and SHA-256 of every other archive member. Evidence
paths are relative to the repository root and were read from the pinned presentation baseline.
Benchmark files and both benchmark documents were checked against the benchmark artifact commit.

After extracting, verify the original frozen input checksums:

```sh
(cd benchmark/aes-v1/data && sha256sum -c SHA256SUMS)
```

Read [the protocol](docs/benchmark-protocol-v1.md) and [the results](docs/benchmark-results-v1.md).
The raw search, oracle, coverage and browser records and derived tables and charts are in
`benchmark/aes-v1/results/`. A fresh clone can use the artifact commit to get the benchmark
scripts alongside the same measured engine and dependency lock:

```sh
git clone https://github.com/Waraku1/speedcubing-evaluator.git
cd speedcubing-evaluator
git switch --detach {ARTIFACT}
pnpm install --frozen-lockfile
(cd benchmark/aes-v1/data && sha256sum -c SHA256SUMS)
```

Use that disposable checkout for the protocol's optional reruns. The protocol records the
commands and how to set aside the shipped records before starting fresh. Timings depend on
the environment described in `benchmark/aes-v1/results/run.json`. The archive itself can
be produced and verified without running searches. In a checkout containing the AES-09AB
exporter and the pinned commits, run:

```sh
python3 scripts/aes_export_research.py /tmp/{ARCHIVE_NAME}
python3 scripts/aes_export_research.py --verify /tmp/{ARCHIVE_NAME}
```

## Interpretation and public access

The constructed corpus and bounded search results describe the recorded stage, frame, move
grammar and budget. The shallow oracle covers designated fixtures. Execution-model coverage
measures the availability of observations. Browser timings are scripted observations and
exclude physical camera testing.

Removing Research and Benchmark routes from a future product version changes that version's
navigation and routes. Historical commits in the public repository and old publicly accessible
deployments can still expose the same material.
"""


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


def digest(data):
    return sha256(data).hexdigest()


def require(condition, message):
    if not condition:
        raise SystemExit(message)


def evidence_files():
    git("merge-base", "--is-ancestor", MEASURED, ARTIFACT)
    git("merge-base", "--is-ancestor", ARTIFACT, BASELINE)
    git("diff", "--quiet", MEASURED, ARTIFACT, "--", "src", "pnpm-lock.yaml",
        "package.json", "next.config.ts")
    git("diff", "--quiet", ARTIFACT, BASELINE, "--", *BENCHMARK_PATHS)

    files = {}
    entries = git("ls-tree", "-rz", BASELINE, "--", *EVIDENCE_PATHS).split(b"\0")
    for entry in filter(None, entries):
        metadata, name = entry.split(b"\t", 1)
        mode, kind, blob = metadata.split()
        path = name.decode()
        require(mode in (b"100644", b"100755") and kind == b"blob", f"Unexpected entry: {path}")
        files[path] = git("cat-file", "blob", blob.decode())
    for path in EVIDENCE_PATHS:
        require(path in files or any(name.startswith(path + "/") for name in files),
                f"Required evidence is missing: {path}")

    dataset_checks = {
        name: digest(files[f"{BENCHMARK}/data/{name}"])
        for name in ("dataset.jsonl", "manifest.json", "supplements.jsonl")
    }
    original_checks = dict((name, checksum) for checksum, name in (
        row.split() for row in files[f"{BENCHMARK}/data/SHA256SUMS"].decode("ascii").splitlines()
    ))
    require(dataset_checks == original_checks and dataset_checks["dataset.jsonl"] == DATASET,
            "Frozen dataset checksums do not match")
    run = json.loads(files[f"{BENCHMARK}/results/run.json"])
    require((run["source"], run["datasetHash"], run["configHash"]) ==
            (MEASURED, DATASET, CONFIGURATION), "Benchmark run identity does not match")
    summary = json.loads(files["src/lib/research/benchmark-summary.json"])
    require(summary["identity"] == {
        "source": MEASURED, "artifacts": ARTIFACT, "dataset": DATASET,
        "configuration": CONFIGURATION,
    }, "Presentation summary identity does not match")
    return files


def archive_contents():
    files = evidence_files()
    files["README.md"] = README.encode()
    manifest = {
        "baselineCommit": BASELINE,
        "measuredSourceCommit": MEASURED,
        "benchmarkArtifactCommit": ARTIFACT,
        "datasetSha256": DATASET,
        "configurationSha256": CONFIGURATION,
        "files": [
            {"path": path, "bytes": len(data), "sha256": digest(data)}
            for path, data in sorted(files.items())
        ],
    }
    files[MANIFEST_NAME] = (json.dumps(manifest, indent=2) + "\n").encode()
    return files


def verify(output, expected):
    with ZipFile(output) as archive:
        require(sorted(archive.namelist()) == sorted(expected), "Archive member list differs")
        require(archive.testzip() is None, "Archive CRC validation failed")
        for path, data in expected.items():
            require(digest(archive.read(path)) == digest(data), f"Archive SHA-256 mismatch: {path}")
    print(f"{digest(output.read_bytes())}  {output}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, nargs="?", default=Path(ARCHIVE_NAME))
    parser.add_argument("--verify", action="store_true", help="Check an existing ZIP against the pins")
    args = parser.parse_args()
    expected = archive_contents()
    if not args.verify:
        with ZipFile(args.archive, "w") as archive:
            for path, data in sorted(expected.items()):
                entry = ZipInfo(path)
                entry.create_system = 3
                entry.external_attr = 0o100644 << 16
                archive.writestr(entry, data, compress_type=ZIP_DEFLATED, compresslevel=9)
    verify(args.archive, expected)


if __name__ == "__main__":
    main()
