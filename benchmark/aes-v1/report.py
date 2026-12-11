"""Render the competition handoff from the actual local records."""
import json
from aggregate import ROOT, OUT, aggregate, read_lines


def fmt(value, digits=1):
    return "—" if value is None else f"{value:,.{digits}f}"


def main():
    result, paired, coverage = aggregate()
    meta=json.loads((OUT/"run.json").read_text())
    searches=read_lines(OUT/"search.jsonl")
    supplements=read_lines(ROOT/"data/supplements.jsonl")
    supp_count=sum(row["caseId"] in {s["id"] for s in supplements} for row in searches)
    totals={row["configuration"]:row for row in result if row["stage"]==row["stratum"]=="all"}
    oracle=read_lines(OUT/"oracle.jsonl")+read_lines(OUT/"oracle-supplement.jsonl")
    ok_oracle=sum(r["agreement"] is True for r in oracle)
    unresolved=sum(r["distance"] is None for r in oracle)
    disagree=sum(r["agreement"] is False for r in oracle)
    measured=sum(r["completed"] for r in totals.values())
    planned=sum(r["planned"] for r in totals.values())
    output=[
        "# AES-07B benchmark results","",
        f"Source commit `{meta['source']}`. Dataset SHA-256 `{meta['datasetHash']}`. "
        f"Configuration SHA-256 `{meta['configHash']}`.",
        "",
        f"**{measured:,}/{planned:,} designated searches completed**. "
        f"Completed supplementary searches {supp_count}/{len(supplements)}. "
        "Each fraction below uses observed rows unless a planned denominator is shown.",
        "",
        f"Node {meta['node']}, {meta['os']} {meta['release']} ({meta['arch']}), {meta['cpu']}, "
        f"{meta['logicalCPUs']} reported logical CPUs, {meta['memoryBytes']:,} reported memory bytes. "
        "Searches ran sequentially. Runtime describes this environment and corpus.",
        "",
        "## Search results","",
        "| Configuration | Completed / planned | Verified | Certified | Timed out | Median / P95 / max ms |",
        "| --- | ---: | ---: | ---: | ---: | ---: |",
    ]
    for config,r in totals.items():
        output.append(f"| {config} | {r['completed']}/{r['planned']} | {r['verified']} | {r['proved']} | {r['timeouts']} | {fmt(r['median_ms'])} / {fmt(r['p95_ms'])} / {fmt(r['max_ms'])} |")
    output+=["","## Shortest search by stage","",
             "| Stage | Standard verified / observed | Standard proved | Deep verified / observed | Deep proved | Standard / Deep median ms |",
             "| --- | ---: | ---: | ---: | ---: | ---: |"]
    by_stage={}
    for r in result:
        if r["stratum"]=="all" and r["stage"]!="all":
            by_stage.setdefault(r["stage"],{})[r["configuration"]]=r
    for stage,rows in by_stage.items():
        a,b=rows["A-standard"],rows["A-deep"]
        output.append(f"| {stage} | {a['verified']}/{a['completed']} | {a['proved']} | {b['verified']}/{b['completed']} | {b['proved']} | {fmt(a['median_ms'])} / {fmt(b['median_ms'])} |")
    common=[r for r in paired if r["stage"]==r["stratum"]=="all"]
    p=next(r for r in common if r["left"]=="A-standard")
    cold=next(r for r in common if r["left"]=="cold-standard")
    output+=["",f"Among **{p['paired']}/{p['planned_pairs']}** observed Standard/Deep pairs, both succeeded for **{p['both_success']}**, "
        f"Standard only **{p['left_only']}**, Deep only **{p['right_only']}**, and neither **{p['neither']}**. "
        f"Median paired Deep minus Standard elapsed time was **{fmt(p['median_right_minus_left_ms'])} ms**.",
        "",
        f"Cold/Standard has **{cold['paired']}/{cold['planned_pairs']}** pairs. Median warm minus cold engine time was "
        f"**{fmt(cold['median_right_minus_left_ms'])} ms**. Process wall time is available separately in the cold records.",
        "",
        "## Multi-objective exploration","",
        "| Configuration | Comparable / total retained candidates | Longer / eligible cases | Longer / all observed cases |",
        "| --- | ---: | ---: | ---: |"]
    for config,r in totals.items():
        if config.startswith("B-"):
            output.append(f"| {config} | {r['comparable']}/{r['comparable']+r['incomplete']} | {r['longer_alternatives']}/{r['eligible']} | {r['longer_alternatives']}/{r['completed']} |")
    output+=["","An eligible case has both a shortest certificate and at least one complete vector. "
        "The summary table includes observed differences from the certified shortest length.",
        "",
        "| Matched allowance comparison | Matched cases | +2 adds a verified algorithm | Same verified set | Longer at +2 only |",
        "| --- | ---: | ---: | ---: | ---: |"]
    for r in common:
        if r["left"] in {"B-legacy-0","B-v2.1-0"} and r["right"] == r["left"][:-1]+"2":
            output.append(f"| {r['left'][2:-2]} | {r['paired']} | {r['right_adds_verified_alternative']} | {r['same_verified_algorithm_set']} | {r['right_only_longer']} |")
    output+=["","## Execution-model coverage","",
        "| Model | Complete / shared algorithms | Modeled / token observations | Median analysis ms |",
        "| --- | ---: | ---: | ---: |"]
    for r in coverage:
        output.append(f"| {r['model']} | {r['complete']}/{r['algorithms']} | {r['modeled']}/{r['token_observations']} | {fmt(r['median_analysis_ms'],3)} |")
    invalid=sum(r["invalid"] for r in searches)
    checked=sum(r["candidateCount"] for r in searches)
    output+=["",f"Independent replay checked **{checked:,}** returned candidates across designated and supplementary searches. "
        f"Invalid candidates **{invalid}**. Retained-set dominance disagreements **{sum(r['paretoAgreement'] is False for r in searches)}**.",
        "",
        f"Shallow oracle attempts **{len(oracle)}**, matching shortest certificates **{ok_oracle}**, disagreements **{disagree}**, "
        f"and unresolved oracle distances **{unresolved}**. "
        "An unresolved result or a missing production certificate does not count as agreement.",
        "","## Browser workflow",""]
    browser=OUT/"browser.json"
    if browser.exists():
        raw=json.loads(browser.read_text())
        output += [f"Chromium {raw['chromium']}, viewport {raw['viewport'][0]} × {raw['viewport'][1]}. "
                   "Each number is one automated wall-clock observation in milliseconds.","",
                   "| Example | Homepage | Example load | Search | Select | Playback | Save | Library |",
                   "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |"]
        for row in raw["output"]:
            output.append("| "+row["example"]+" | "+" | ".join(fmt(row["times"].get(key)) for key in
                ("homepage","example","search","selection","playback","save","library"))+" |")
        errors=[row["example"] for row in raw["output"] if row["error"]]
        if errors:
            output += ["","Incomplete browser paths are recorded with their errors in the raw browser JSON."]
    else:
        output += ["No browser observations are present in this snapshot."]
    output+=["","## Evidence and limits","",
        "Discovery, certificates and statistical summaries refer to the frozen constructed dataset and the retained archives. "
        "The certified length applies to the configured stage and move grammar. The shallow oracle exercises bounded fixtures. "
        "Experimental model coverage measures availability of observations. Automated browser measurements exclude physical camera testing.",
        "",
        "[Shortest-search chart](../benchmark/aes-v1/results/shortest.svg) · "
        "[Multi-objective chart](../benchmark/aes-v1/results/multi-objective.svg) · "
        "[Execution coverage chart](../benchmark/aes-v1/results/coverage.svg)", "",
        "[Protocol](benchmark-protocol-v1.md) · [Raw records and CSV tables](../benchmark/aes-v1/results) · "
        "[Frozen dataset and hashes](../benchmark/aes-v1/data)",""]
    (ROOT.parent.parent/"docs/benchmark-results-v1.md").write_text("\n".join(output),encoding="utf-8")


if __name__=="__main__":
    main()
