#!/usr/bin/env python3
"""
Run every corpus pattern through StitchCheck's parser and report real coverage.

This is the measurement the tool has been missing: not four hand-picked
patterns, but ~36 published patterns written by many different designers.

Reports per pattern:
  * rows parsed vs rows found in the text (a parser that finds 8 of 40 rows
    is failing even if the 8 it found are all correct)
  * how many rows agree with the pattern's own printed count
  * how many disagree (FALSE ALARMS if the pattern is correct)

The distinction between "wrong" and "couldn't read" is the whole point. A
pattern where 30 rows read "as printed" is not a pass; it is a failure to
understand, and it needs to be reported as such rather than counted as fine.
"""
import json
import os
import re
import subprocess

CORPUS = os.path.expanduser("~/clawd/projects/stitchcheck/corpus")
APP = os.path.expanduser("~/clawd/projects/stitchcheck/app")

ROW_RE = re.compile(
    r'^\s*(?:R|Rnd|Round|Row|Rows|Rnds|Rounds)\s*\d+'
    r'(?:\s*[-\u2013]\s*\d+)?\s*[:.\-)]', re.I)
COUNT_RE = re.compile(r'\(\s*\d+\s*(?:sts?|stitches?)?\s*\)', re.I)


def analyse(path):
    js = r"""
const core = require('%s/core.js');
const fs = require('fs');
const txt = fs.readFileSync(process.argv[1], 'utf8');
const a = core.analyse(txt);
const out = [];
for (const s of a.sections) for (const r of s.rows) {
  out.push({label: r.label, computed: r.computed, declared: r.declared,
            state: r.state || null});
}
console.log(JSON.stringify(out));
""" % APP
    p = subprocess.run(["node", "-e", js, path], capture_output=True, text=True)
    if p.returncode != 0:
        return None, p.stderr[:200]
    try:
        return json.loads(p.stdout), None
    except Exception as e:
        return None, str(e)


def main():
    results = []
    for fn in sorted(os.listdir(CORPUS)):
        if not fn.endswith(".txt"):
            continue
        path = os.path.join(CORPUS, fn)
        label = fn[:-4]
        raw = open(path).read()
        text_rows = sum(1 for l in raw.split("\n") if ROW_RE.match(l))
        counts = sum(1 for l in raw.split("\n") if ROW_RE.match(l)
                     and COUNT_RE.search(l))

        rows, err = analyse(path)
        if rows is None:
            results.append({"label": label, "error": err, "text_rows": text_rows})
            print(f"{label:25} PARSE ERROR {err[:60]}")
            continue

        # Collapse range-expanded duplicates: analyse() expands "R4-6" into
        # three rows, so parsed can legitimately exceed the literal line count.
        parsed = len(rows)
        both = [r for r in rows if r["computed"] is not None
                and r["declared"] is not None]
        agree = [r for r in both if r["computed"] == r["declared"]]
        disagree = [r for r in both if r["computed"] != r["declared"]]
        unchecked = [r for r in rows if r["declared"] is not None
                     and r["computed"] is None]

        results.append({
            "label": label, "text_rows": text_rows, "counted_lines": counts,
            "parsed": parsed, "comparable": len(both),
            "agree": len(agree), "disagree": len(disagree),
            "unchecked": len(unchecked),
            "disagree_rows": [{"row": r["label"], "computed": r["computed"],
                               "declared": r["declared"]} for r in disagree][:8],
        })
        cov = len(both) / parsed if parsed else 0
        acc = len(agree) / len(both) if both else 0
        print(f"{label:25} parsed {parsed:3}  comparable {len(both):3}  "
              f"agree {len(agree):3}  disagree {len(disagree):2}  "
              f"coverage {cov:5.0%}  accuracy {acc:5.0%}")

    json.dump(results, open(os.path.join(CORPUS, "results.json"), "w"), indent=1)

    ok = [r for r in results if "error" not in r]
    tot_parsed = sum(r["parsed"] for r in ok)
    tot_cmp = sum(r["comparable"] for r in ok)
    tot_agree = sum(r["agree"] for r in ok)
    tot_dis = sum(r["disagree"] for r in ok)
    print("\n" + "=" * 72)
    print(f"patterns: {len(ok)}")
    print(f"rows parsed:      {tot_parsed}")
    print(f"rows comparable:  {tot_cmp}  ({tot_cmp/tot_parsed:.0%} of parsed rows "
          f"have a printed count to check against)")
    print(f"agree:            {tot_agree}  ({tot_agree/tot_cmp:.1%} of comparable)")
    print(f"DISAGREE:         {tot_dis}  <- false alarms if the pattern is correct")
    zero = [r["label"] for r in ok if r["comparable"] == 0]
    print(f"\npatterns with nothing checkable ({len(zero)}): {', '.join(zero)}")


if __name__ == "__main__":
    main()
