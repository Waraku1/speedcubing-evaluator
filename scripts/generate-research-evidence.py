"""Project the frozen AES-07B evidence into a small, deterministic page asset."""

import argparse
from collections import Counter
import csv
from hashlib import sha256
import io
import json
from pathlib import Path
from statistics import median
import subprocess

ROOT = Path(__file__).resolve().parents[1]
BENCHMARK = "c2bba6d04a4d1bb08ff5aa36bb20537d578973e9"
SOURCE = "fc85fd7310ab9994e019ef32f5fba31de35213f8"
DATASET = "773709d0bf1329796f21b9688723d8a054cc5f3a8c3e29dff47964da66836828"
CONFIG = "2e5287fdd615cbf2a89acd48d203e92a745a87c3bdd6dac9299952dfcf89da24"
OUTPUT = ROOT / "src/lib/research/benchmark-summary.json"


def require(condition, message):
    if not condition:
        raise SystemExit(message)


def frozen(name):
    path = f"benchmark/aes-v1/{name}"
    raw = subprocess.check_output(["git", "show", f"{BENCHMARK}:{path}"], cwd=ROOT)
    require((ROOT / path).read_bytes() == raw, f"Local evidence differs from {BENCHMARK}: {path}")
    return raw


def jsonl(raw):
    return [json.loads(line) for line in raw.splitlines()]


def table(name):
    raw = frozen(f"results/{name}.csv").decode("utf-8")
    return list(csv.DictReader(io.StringIO(raw)))


def fields(row, integers=(), decimals=()):
    return {**{key: int(row[key]) for key in integers}, **{key: float(row[key]) for key in decimals}}


def timing_row(row):
    return fields(row, ("planned", "completed", "verified", "proved", "timeouts"),
                  ("median_ms", "p95_ms", "max_ms"))


def project():
    files = {name: frozen(f"data/{name}") for name in ("manifest.json", "dataset.jsonl", "supplements.jsonl")}
    checksums = {name: digest for digest, name in
                 (line.split() for line in frozen("data/SHA256SUMS").decode("ascii").splitlines())}
    require(checksums == {name: sha256(raw).hexdigest() for name, raw in files.items()}, "Dataset checksums differ")
    manifest = json.loads(files["manifest.json"])
    coverage_manifest = json.loads(frozen("results/coverage-manifest.json"))
    run = json.loads(frozen("results/run.json"))
    browser = json.loads(frozen("results/browser.json"))
    require(run["source"] == manifest["source"] == browser["source"] == SOURCE, "Measured source mismatch")
    require(run["datasetHash"] == manifest["datasetHash"] == coverage_manifest["datasetHash"] ==
            checksums["dataset.jsonl"] == DATASET, "Dataset identity mismatch")
    require(manifest["supplementaryHash"] == checksums["supplements.jsonl"], "Supplement identity mismatch")
    require(run["configHash"] == CONFIG, "Configuration mismatch")

    cases = jsonl(files["dataset.jsonl"])
    supplements = {case["id"] for case in jsonl(files["supplements.jsonl"])}
    stage_by_case = {case["id"]: f'{case["goal"]["method"]} / {case["goal"]["id"]}' for case in cases}
    stage_counts = Counter(stage_by_case.values())
    require(len(stage_by_case) == len(cases) == manifest["count"], "Primary case count mismatch")

    search_raw = frozen("results/search.jsonl")
    require(sha256(search_raw).hexdigest() == coverage_manifest["searchRecordsHash"], "Search snapshot mismatch")
    searches = jsonl(search_raw)
    require(all((row["source"], row["datasetHash"], row["configHash"]) == (SOURCE, DATASET, CONFIG)
                for row in searches), "Search record identity mismatch")
    primary = [row for row in searches if row["caseId"] in stage_by_case]
    supplemental = [row for row in searches if row["caseId"] in supplements]
    require(len(searches) == len(primary) + len(supplemental), "Unexpected search case")

    summary = {(r["stage"], r["configuration"]): r for r in table("summary") if r["stratum"] == "all"}
    totals = {config: timing_row(row) for (stage, config), row in summary.items() if stage == "all"}
    for config, stats in totals.items():
        records = [row for row in primary if row["configuration"] == config]
        require((stats["completed"], stats["verified"], stats["proved"], stats["timeouts"]) ==
                (len(records), sum(r["verified"] for r in records),
                 sum(r["provenLength"] is not None for r in records), sum(r["timedOut"] is True for r in records)),
                f"Aggregate disagrees with raw search records: {config}")

    stages = []
    for stage, count in stage_counts.items():
        stages.append({
            "stage": stage, "cases": count,
            "standard": timing_row(summary[(stage, "A-standard")]),
            "deep": timing_row(summary[(stage, "A-deep")]),
        })

    paired = {
        f'{r["left"]}/{r["right"]}': fields(r, (
            "planned_pairs", "paired", "both_success", "left_only", "right_only", "neither",
            "right_adds_verified_alternative", "same_verified_algorithm_set", "right_only_longer"
        ), ("median_right_minus_left_ms",))
        for r in table("paired") if r["stage"] == r["stratum"] == "all"
    }
    alternatives = [{
        "configuration": config, **fields(summary[("all", config)],
                                         ("completed", "comparable", "incomplete", "eligible", "longer_alternatives"))
    } for config in totals if config.startswith("B-")]
    coverage = [{
        "model": r["model"],
        **fields(r, ("algorithms", "complete", "modeled", "token_observations"), ("median_analysis_ms",)),
    } for r in table("coverage")]
    require(all(r["algorithms"] == coverage_manifest["count"] for r in coverage), "Coverage corpus mismatch")

    oracle = jsonl(frozen("results/oracle.jsonl")) + jsonl(frozen("results/oracle-supplement.jsonl"))
    cold_wall = [r["processWallMs"] for r in primary if r["configuration"] == "cold-standard"]
    return {
        "identity": {"source": SOURCE, "dataset": DATASET, "configuration": CONFIG, "artifacts": BENCHMARK},
        "environment": {key: run[key] for key in ("node", "os", "release", "arch", "cpu", "logicalCPUs", "memoryBytes")},
        "counts": {"cases": len(cases), "planned": sum(row["planned"] for row in totals.values()),
                   "completed": len(primary), "supplements": len(supplements), "supplementCompleted": len(supplemental)},
        "bounds": {"standardMs": next(r["budgetMs"] for r in primary if r["configuration"] == "A-standard"),
                   "deepMs": next(r["budgetMs"] for r in primary if r["configuration"] == "A-deep")},
        "search": {label: totals[key] for label, key in (
            ("standard", "A-standard"), ("deep", "A-deep"), ("cold", "cold-standard")
        )},
        "stages": stages,
        "pairs": paired,
        "coldProcessMedianMs": median(cold_wall),
        "alternatives": alternatives,
        "coverage": {"algorithms": coverage_manifest["count"], "models": coverage},
        "verification": {
            "candidates": sum(r["candidateCount"] for r in searches),
            "invalid": sum(r["invalid"] for r in searches),
            "dominanceDisagreements": sum(r["paretoAgreement"] is False for r in searches),
            "oracleAttempts": len(oracle),
            "oracleMatches": sum(r["agreement"] is True for r in oracle),
            "oracleUnresolved": sum(r["distance"] is None for r in oracle),
            "oracleDisagreements": sum(r["agreement"] is False for r in oracle),
        },
        "browser": {key: browser[key] for key in ("chromium", "node", "viewport", "output")},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Check the tracked summary without writing it")
    args = parser.parse_args()
    expected = (json.dumps(project(), ensure_ascii=False, indent=2, allow_nan=False) + "\n").encode("utf-8")
    if args.check:
        require(OUTPUT.exists() and OUTPUT.read_bytes() == expected, f"Stale summary: {OUTPUT.relative_to(ROOT)}")
    else:
        OUTPUT.write_bytes(expected)
    print(f"{'Verified' if args.check else 'Generated'} {OUTPUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
