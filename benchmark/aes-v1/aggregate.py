"""Aggregate a frozen search JSONL snapshot. Python 3 with optional Matplotlib."""
import argparse
import csv
import gzip
import json
import math
from pathlib import Path
from collections import Counter, defaultdict
from statistics import median

ROOT = Path(__file__).parent
OUT = ROOT / "results"


def read_lines(path):
    if not path.exists():
        return []
    opener = gzip.open if path.suffix == ".gz" else open
    with opener(path, "rt", encoding="utf-8") as stream:
        return [json.loads(line) for line in stream if line.strip()]


def percentile(values, p):
    return sorted(values)[math.ceil(p * len(values)) - 1] if values else None


def summarize(group, planned):
    timings = [r["elapsedMs"] for r in group]
    successes = [r["elapsedMs"] for r in group if r["verified"]]
    comparable = sum(r["comparable"] or 0 for r in group)
    incomplete = sum(r["incomplete"] or 0 for r in group)
    eligible = sum(bool(r["comparable"]) and r["provenLength"] is not None for r in group)
    alternatives = sum(bool(r["longerDeltas"]) for r in group)
    div = lambda n, d: n / d if d else None
    return {
        "planned": planned, "completed": len(group), "verified": len(successes),
        "discovery_rate": div(len(successes), len(group)),
        "proved": sum(r["provenLength"] is not None for r in group),
        "proof_rate": div(sum(r["provenLength"] is not None for r in group), len(group)),
        "timeouts": sum(r["timedOut"] is True for r in group),
        "timeout_rate": div(sum(r["timedOut"] is True for r in group), len(group)),
        "cancelled": sum(r["cancelled"] is True for r in group), "failures": sum(bool(r["failure"]) for r in group),
        "invalid_candidates": sum(r["invalid"] for r in group),
        "median_ms": median(timings) if timings else None,
        "p95_ms": percentile(timings, .95), "max_ms": max(timings, default=None),
        "successful_median_ms": median(successes) if successes else None,
        "successful_p95_ms": percentile(successes, .95), "successful_max_ms": max(successes, default=None),
        "comparable": comparable, "incomplete": incomplete, "pooled_vector_rate": div(comparable,comparable+incomplete),
        "median_case_vector_rate": median(r["comparable"]/(r["comparable"]+r["incomplete"]) for r in group
            if r["comparable"] is not None and r["comparable"]+r["incomplete"]) if comparable+incomplete else None,
        "nondominated": sum(r["nondominated"] or 0 for r in group),
        "eligible": eligible, "longer_alternatives": alternatives,
        "longer_all_rate": div(alternatives,len(group)) if any(r["comparable"] is not None for r in group) else None,
        "longer_eligible_rate": div(alternatives,eligible),
        "longer_turn_deltas": json.dumps(dict(sorted(Counter(d for r in group for d in r["longerDeltas"] or []).items()))),
        "pareto_disagreements": sum(r["paretoAgreement"] is False for r in group),
    }


def write_table(name, rows):
    if rows:
        with (OUT / (name+".csv")).open("w", newline="", encoding="utf-8") as stream:
            csv_writer=csv.DictWriter(stream,fieldnames=list(rows[0]),lineterminator="\n")
            csv_writer.writeheader()
            csv_writer.writerows(rows)


def paired(pairs):
    counts=Counter((a["verified"],b["verified"]) for a,b in pairs)
    deltas=[b["elapsedMs"]-a["elapsedMs"] for a,b in pairs]
    return {"paired":len(pairs),"both_success":counts[True,True],"left_only":counts[True,False],
            "right_only":counts[False,True],"neither":counts[False,False],
            "median_right_minus_left_ms":median(deltas) if deltas else None,
            "both_longer":sum(bool(a["longerDeltas"]) and bool(b["longerDeltas"]) for a,b in pairs),
            "left_only_longer":sum(bool(a["longerDeltas"]) and not b["longerDeltas"] for a,b in pairs),
            "right_only_longer":sum(not a["longerDeltas"] and bool(b["longerDeltas"]) for a,b in pairs),
            "neither_longer":sum(not a["longerDeltas"] and not b["longerDeltas"] for a,b in pairs),
            "same_verified_algorithm_set":sum(valid_ids(a)==valid_ids(b) for a,b in pairs),
            "right_adds_verified_alternative":sum(bool(valid_ids(b)-valid_ids(a)) for a,b in pairs)}


def valid_ids(row):
    return {c["algorithm"] for c in row["candidates"] if not c["error"]}


def aggregate():
    manifest=json.loads((ROOT/"data/manifest.json").read_text())
    cases=read_lines(ROOT/"data/dataset.jsonl")
    by_id={c["id"]:c for c in cases}
    keys=[]
    for c in cases:
        key=c["goal"]["method"]+" / "+c["goal"]["id"]
        if key not in keys:
            keys.append(key)
    eligible={"A-standard":set(by_id),"A-deep":set(by_id),"cold-standard":set(manifest["cold"])}
    for model in ["legacy","v2.1"]:
        for allowance in [0,2]:
            eligible[f"B-{model}-{allowance}"]=set(manifest["multi"])
    by_config=defaultdict(dict)
    for r in read_lines(OUT/"search.jsonl"):
        if r["caseId"] in by_id and r["configuration"] in eligible:
            bucket=by_config[r["configuration"]]
            if r["caseId"] in bucket:
                raise ValueError("Duplicate measurement")
            bucket[r["caseId"]]=r
    result=[]; paired_rows=[]
    for stage in ["all",*keys]:
        for stratum in ["all","near-goal","intermediate","complex"]:
            allowed={cid for cid,c in by_id.items() if (stage=="all" or c["goal"]["method"]+" / "+c["goal"]["id"]==stage)
                     and (stratum=="all" or c["stratum"]==stratum)}
            for config in eligible:
                subset=[r for cid,r in by_config[config].items() if cid in allowed]
                result.append({"stage":stage,"stratum":stratum,"configuration":config,**summarize(subset,len(eligible[config]&allowed))})
            comparisons=[("A-standard","A-deep"),("cold-standard","A-standard"),
                         ("B-legacy-0","B-legacy-2"),("B-v2.1-0","B-v2.1-2"),
                         ("B-legacy-0","B-v2.1-0"),("B-legacy-2","B-v2.1-2")]
            for left,right in comparisons:
                common=allowed&by_config[left].keys()&by_config[right].keys()
                paired_rows.append({"stage":stage,"stratum":stratum,"left":left,"right":right,
                    "planned_pairs":len(allowed&eligible[left]&eligible[right]),
                    **paired([(by_config[left][cid],by_config[right][cid]) for cid in common])})
    write_table("summary",result)
    write_table("paired",paired_rows)
    coverage=defaultdict(list)
    for row in read_lines(OUT/"coverage.jsonl.gz"):
        coverage[row["model"]].append(row)
    coverage_rows=[]; token_rows=[]; channel_rows=[]
    for model,rows in coverage.items():
        complete=sum(r["complete"] for r in rows)
        tokens=Counter(t for r in rows for t,_ in r["moves"]); modeled=Counter(t for r in rows for t,ok in r["moves"] if ok)
        coverage_rows.append({"model":model,"algorithms":len(rows),"complete":complete,"complete_rate":complete/len(rows),
            "token_observations":tokens.total(),"modeled":modeled.total(),"median_analysis_ms":median(r["elapsedMs"] for r in rows)})
        token_rows.extend({"model":model,"token":t,"total":tokens[t],"modeled":modeled[t],"unsupported":tokens[t]-modeled[t]} for t in sorted(tokens))
        counts=defaultdict(Counter)
        for row in rows:
            for channel,counts_for_channel in row["channels"].items():
                counts[channel].update(counts_for_channel)
        channel_rows.extend({"model":model,"channel":key,**value} for key,value in sorted(counts.items()))
    write_table("coverage",coverage_rows)
    write_table("token-coverage",token_rows)
    write_table("channel-coverage",channel_rows)
    return result,paired_rows,coverage_rows


def charts(result,coverage):
    import matplotlib.pyplot as plt
    plt.rcParams.update({"font.size":10,"axes.spines.top":False,"axes.spines.right":False,"svg.hashsalt":"AES-07B"})
    from matplotlib.ticker import PercentFormatter

    def save_svg(fig, name):
        path = OUT / name
        fig.savefig(path, metadata={"Date": None})
        path.write_text("\n".join(line.rstrip() for line in path.read_text().splitlines())+"\n", encoding="utf-8")

    all_stages=[r for r in result if r["stage"]!="all" and r["stratum"]=="all"]
    fig,axes=plt.subplots(1,2,figsize=(13,6),layout="constrained",sharey=True)
    for offset,cfg,color in [(-.19,"A-standard","#31678e"),(.19,"A-deep","#287859")]:
        sub=[r for r in all_stages if r["configuration"]==cfg]
        y=[i+offset for i in range(len(sub))]
        observed=[(i,r) for i,r in zip(y,sub) if r["completed"]]
        axes[0].barh([i for i,_ in observed],[r["discovery_rate"] for _,r in observed],height=.34,color=color,label=cfg.removeprefix("A-").title())
        for i,r in zip(y,sub):
            axes[0].text(min(.96, r["discovery_rate"] or 0)+.014,i,f'{r["verified"]}/{r["completed"]}' if r["completed"] else "—",va="center",fontsize=8)
        for i,r in zip(y,sub):
            if r["completed"]:
                axes[1].plot([max(.1,r["median_ms"]),max(.1,r["p95_ms"])],[i,i],color=color)
                axes[1].scatter(max(.1,r["median_ms"]),i,color=color,s=20)
    axes[0].set(yticks=range(len(sub)),yticklabels=[r["stage"] for r in sub],xlim=(0,1.16),xlabel="Verified discovery · observed runs")
    axes[0].xaxis.set_major_formatter(PercentFormatter(1));axes[0].invert_yaxis();axes[0].legend()
    axes[1].set(xscale="log",xlabel="Median to P95 elapsed time (ms, log scale)")
    fig.suptitle("AES · Standard and Deep shortest search",fontsize=16,fontweight="bold")
    save_svg(fig,"shortest.svg");plt.close(fig)
    b=[r for r in result if r["stage"]==r["stratum"]=="all" and r["configuration"].startswith("B-") and r["completed"]]
    if b:
        fig,ax=plt.subplots(figsize=(8.5,4),layout="constrained")
        labels=[r["configuration"][2:] for r in b]
        ax.barh(labels,[r["longer_all_rate"] for r in b],color="#287859")
        for i,r in enumerate(b):
            ax.text(r["longer_all_rate"]+.015,i,f'{r["longer_alternatives"]}/{r["completed"]} observed',va="center")
        ax.set(xlim=(0,1.18),xlabel="Cases retaining a longer non-dominated candidate")
        ax.xaxis.set_major_formatter(PercentFormatter(1));ax.invert_yaxis()
        ax.set_title("AES · Longer alternatives against the shortest certificate",fontweight="bold")
        save_svg(fig,"multi-objective.svg");plt.close(fig)
    if coverage:
        fig,ax=plt.subplots(figsize=(8.5,4),layout="constrained")
        ax.barh([r["model"] for r in coverage],[r["complete_rate"] for r in coverage],color="#31678e")
        for i,r in enumerate(coverage):
            ax.text(r["complete_rate"]+.015,i,f'{r["complete"]:,}/{r["algorithms"]:,}',va="center")
        ax.set(xlim=(0,1.18),xlabel="Complete vector fraction");ax.xaxis.set_major_formatter(PercentFormatter(1));ax.invert_yaxis()
        ax.set_title("AES · Execution-model coverage on a shared verified corpus",fontweight="bold")
        save_svg(fig,"coverage.svg");plt.close(fig)


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--charts",action="store_true")
    args=parser.parse_args()
    summary, comparisons, coverage=aggregate()
    if args.charts:
        charts(summary,coverage)
