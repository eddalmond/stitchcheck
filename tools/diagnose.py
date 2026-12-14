#!/usr/bin/env python3
"""
Diagnose WHY rows fail, across the whole corpus.

Fixing one notation at a time from a single failing example is slow and
biased — it fixes whatever I happened to look at first. This collects every
disagreeing row, pairs it with the source text that produced it, and groups
them so the dominant failure class is obvious.
"""
import json
import os
import re
import subprocess
from collections import Counter

CORPUS = os.path.expanduser("~/clawd/projects/stitchcheck/corpus")
APP = os.path.expanduser("~/clawd/projects/stitchcheck/app")

JS = r"""
const core = require('%s/core.js');
const fs = require('fs');
const txt = fs.readFileSync(process.argv[1], 'utf8');
const a = core.analyse(txt);
const out = [];
for (const s of a.sections) for (const r of s.rows) {
  out.push({label: r.label, body: r.body || r.text || '',
            computed: r.computed, declared: r.declared, state: r.state || null});
}
console.log(JSON.stringify(out));
""" % APP


def analyse(path):
    p = subprocess.run(["node", "-e", JS, path], capture_output=True, text=True)
    if p.returncode != 0:
        return []
    return json.loads(p.stdout)


def shape(body):
    """Reduce a row to its structural shape so similar rows group together."""
    s = body.lower()
    s = re.sub(r'\d+', 'N', s)
    s = re.sub(r'[^a-z ]+', ' ', s)
    s = re.sub(r'\s+', ' ', s).strip()
    return s[:60]


rows = []
for fn in sorted(os.listdir(CORPUS)):
    if not fn.endswith(".txt"):
        continue
    allrows = analyse(os.path.join(CORPUS, fn))
    # A disagreement is only a ROOT if it isn't inherited from one above it.
    # "1 SC in each st (26 sts)" computes 4 purely because the row before it
    # was wrong — it is correct at the right width. Without this, one typo
    # reads as a dozen parser bugs and sends you fixing rows that work.
    blocked = False
    for r in allrows:
        if r["computed"] is not None and r["declared"] is not None \
                and r["computed"] != r["declared"]:
            rows.append({**r, "file": fn[:-4], "shape": shape(r.get("body", "")),
                         "cascade": blocked})
            blocked = True

print(f"{len(rows)} disagreeing rows across the corpus "
      f"({sum(1 for r in rows if not r['cascade'])} root, "
      f"{sum(1 for r in rows if r['cascade'])} cascaded)\n")
print("TOP FAILURE SHAPES")
print("-" * 78)
for sh, n in Counter(r["shape"] for r in rows if not r["cascade"]).most_common(18):
    print(f"{n:4}x  {sh}")

print("\nSAMPLE OF EACH")
print("-" * 78)
seen = set()
for r in rows:
    if r["shape"] in seen:
        continue
    seen.add(r["shape"])
    if len(seen) > 14:
        break
    print(f"[{r['file']} R{r['label']}] {r.get('body','')[:78]}")
    print(f"     computed {r['computed']} vs declared {r['declared']}"
          + ("   (cascade — correct on its own)" if r["cascade"] else ""))

json.dump(rows, open(os.path.join(CORPUS, "failures.json"), "w"), indent=1)
