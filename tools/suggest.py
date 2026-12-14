#!/usr/bin/env python3
"""
Propose SUGGESTED AMENDMENTS for rows that disagree with their declared count.

The rule the parser is held to: the pattern is the authority. When a published
pattern's arithmetic doesn't close, we report the disagreement rather than
guess an interpretation. An amendment is the opposite direction of that
policy — a human reading the pattern and saying "here is the missing token".

So nothing here is applied automatically. Each candidate is a concrete edit
to the row text, and it is only reported if the REAL parser then computes the
declared count from the row beneath it. Candidates are generated from the
row's own notation (its own sibling rows, its own repeat shape), never from a
hardcoded table, and the arithmetic is the parser's, not this script's.

    node/python3 tools/suggest.py            # all root disagreements
    python3 tools/suggest.py --file X.txt
"""
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CORPUS = os.path.join(ROOT, "corpus")
APP = os.path.join(ROOT, "app")

# Analyse a candidate amendment IN CONTEXT: the parser needs the rows above it
# to know the starting width, so we splice the amended text over the original
# line and re-run the whole file. A candidate that only "works" in isolation
# proves nothing.
JS = r"""
const core = require(process.env.SC_CORE);
const fs = require('fs');
const file = process.argv[1];
const lineNo = +process.argv[2];     // 1-based
const replacement = process.argv[3];
const txt = fs.readFileSync(file, 'utf8');
const lines = txt.split('\n');
const orig = lines[lineNo - 1];
lines[lineNo - 1] = replacement;
const a = core.analyse(lines.join('\n'));
const rows = a.sections.flatMap(s => s.rows);
// find the row that came from this line, by matching its body
let hit = null;
for (const r of rows) if ((r.body || '').trim() && replacement.includes((r.body || '').trim())) hit = r;
if (!hit) {
  // fall back: the row whose body matches the replaced body
  const oldBody = orig.replace(/^[^:]*:\s*/, '').trim();
  for (const r of rows) if ((r.body || '').trim() === oldBody) hit = r;
}
console.log(JSON.stringify(hit ? {computed: hit.computed, declared: hit.declared,
  body: hit.body, confidence: hit.confidence} : null));
"""


def sc_env():
    env = dict(os.environ)
    env["SC_CORE"] = os.path.join(APP, "core.js")
    return env


def run_js(script, args):
    p = subprocess.run(["node", "-e", script, *args], capture_output=True,
                       text=True, env=sc_env())
    return p.stdout.strip()


def whole_file(path):
    script = r"""
const core = require(process.env.SC_CORE);
const fs = require('fs');
const a = core.analyse(fs.readFileSync(process.argv[1], 'utf8'));
const out = [];
for (const s of a.sections) for (const r of s.rows)
  out.push({label: r.label, body: r.body || '', computed: r.computed,
            declared: r.declared, confidence: r.confidence});
console.log(JSON.stringify(out));
"""
    raw = run_js(script, [path])
    return json.loads(raw) if raw else []


def try_amendment(path, line_no, new_line):
    """Splice new_line in place of line line_no and return the resulting row."""
    raw = run_js(JS, [path, str(line_no), new_line])
    if not raw:
        return None
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        return None


def split_label(line):
    m = re.match(r"^([^:]*):\s*(.*)$", line)
    return (m.group(1), m.group(2)) if m else ("", line)


def candidates(body, prev_bodies):
    """Generate amendment candidates from the row's own notation.

    Each candidate is (description, new_body). The generator is deliberately
    narrow: it only proposes repairs of the kind an author actually makes —
    a dropped stitch token, a truncated repeat unit, a missing trailing
    segment. It never re-implements counting.
    """
    out = []

    # 1. A bare number inside an asterisk group: "* 1 INC, 11, * repeat 2"
    #    The number is a stitch count with its stitch name dropped.
    #    Sibling rows in the same pattern tell us what the name should be.
    for m in re.finditer(r"(\*\s*(?:[^*]*?,\s*)?)(\d+)(\s*,)", body):
        # look at neighbouring rows for the same construction
        hint = None
        for pb in prev_bodies:
            g = re.search(r"\*\s*1\s+(INC|DEC|SC)\b.*?,\s*(\d+)\s+(SC|DEC|INC)\b", pb, re.I)
            if g:
                hint = g.group(3).upper()
                break
        for tok in ([hint] if hint else []) + ["SC", "sc", "ST", "st"]:
            if not tok:
                continue
            nb = body[:m.start(2)] + f"{m.group(2)} {tok}" + body[m.end(2):]
            out.append((f"missing stitch name on '{m.group(2)}' -> '{m.group(2)} {tok}'", nb))

    # 2. Trailing segment present in a sibling row with the same repeat shape.
    #    "3 sc, inc, 6 sc, inc repeat 7 times" while the row above it wrote
    #    "..., repeat 5 times, 3 sc." — the tail got dropped.
    m = re.search(r"(repeat\s+(?:x\s*)?\d+\s*times?)\s*\.?\s*(\(\s*\d+\s*(?:sts?|stitches?)?\s*\))?\s*$",
                  body, re.I)
    if m:
        rep = m.group(1)
        # find a sibling row with the same unit shape that HAS a tail
        for pb in prev_bodies:
            sib = re.search(r"repeat\s+(?:x\s*)?\d+\s*times?\s*,\s*([^.(]+?)\s*[.(]", pb, re.I)
            if sib:
                tail = sib.group(1).strip()
                # rebuild: insert tail after the repeat phrase
                insert_at = m.end(1)
                rest = body[insert_at:]
                nb = body[:insert_at] + f", {tail}" + rest
                out.append((f"dropped trailing segment '{tail}' (as in a sibling row)", nb))
                break

    # 3. Trailing segment of the same kind as the row's own leading head:
    #    head "3 sc" appears at the start, so try restoring it at the end.
    head = re.match(r"^\s*(\d+\s*(?:sc|dc|hdc|tr)?\s*(?:sc|dc|hdc|tr))", body, re.I)
    if m and head:
        insert_at = m.end(1)
        nb = body[:insert_at] + f", {head.group(1)}" + body[insert_at:]
        out.append((f"dropped trailing segment matching the row's own head "
                    f"'{head.group(1)}'", nb))

    # 4. Repeat count off by one: the unit's consumption disagrees with the
    #    row beneath. Try N-1 and N+1 with the same tail.
    if m is not None:
        rep = m.group(1)
        nm = re.search(r"\d+", rep)
        if nm:
            n = int(nm.group())
            for delta in (-1, 1):
                if n + delta < 1:
                    continue
                ph = re.search(r"(\d+)(\s*times?)", rep)
                if not ph:
                    continue
                nb = body.replace(ph.group(0),
                                  ph.group(0).replace(str(n), str(n + delta)), 1)
                out.append((f"repeat count {n} -> {n + delta}", nb))

    return out


def main():
    only = None
    if "--file" in sys.argv:
        only = sys.argv[sys.argv.index("--file") + 1]

    files = sorted(f for f in os.listdir(CORPUS) if f.endswith(".txt"))
    if only:
        files = [f for f in files if only in f]

    results = []
    for fn in files:
        path = os.path.join(CORPUS, fn)
        with open(path) as fh:
            lines = fh.read().split("\n")
        rows = whole_file(path)
        if not rows:
            continue

        # Map row -> source line by matching body text, walking in order so
        # repeated bodies ("1 SC in each st") bind to successive lines.
        body_to_lines = {}
        for i, ln in enumerate(lines, 1):
            _, b = split_label(ln)
            body_to_lines.setdefault(b.strip(), []).append(i)

        blocked = False
        for r in rows:
            if r["computed"] is None or r["declared"] is None:
                continue
            bad = r["computed"] != r["declared"]
            if not bad:
                continue
            cascade = blocked
            blocked = True
            if cascade:
                continue

            body = r["body"].strip()
            hits = body_to_lines.get(body, [])
            if not hits:
                continue
            line_no = hits.pop(0)

            prev_bodies = [x["body"] for x in rows
                           if x["label"] is not None and x["label"] < r["label"]]
            prev_bodies = [b for b in prev_bodies if b]

            found = None
            tried = []
            for desc, nb in candidates(body, prev_bodies):
                label, _ = split_label(lines[line_no - 1])
                new_line = f"{label}: {nb}" if label else nb
                got = try_amendment(path, line_no, new_line)
                tried.append((desc, nb, got))
                if got and got.get("computed") == r["declared"]:
                    found = (desc, nb, got)
                    break

            results.append({
                "file": fn, "label": r["label"], "line": line_no,
                "as_printed": body, "computed": r["computed"],
                "declared": r["declared"],
                "amendment": found[1] if found else None,
                "reason": found[0] if found else None,
                "after": found[2] if found else None,
                "tried": [(d, b, (g or {}).get("computed")) for d, b, g in tried],
            })

    if not results:
        print("No root disagreements.")
        return

    for r in results:
        print("=" * 78)
        print(f"{r['file']} line {r['line']}  (row {r['label']})")
        print(f"  as printed : {r['as_printed']}")
        print(f"  computes   : {r['computed']} vs declared {r['declared']}"
              f"   [{r['declared'] - r['computed']:+d}]")
        if r["amendment"]:
            print(f"  SUGGESTION : {r['amendment']}")
            print(f"  why        : {r['reason']}")
            print(f"  verified   : parser now gives {r['after']['computed']} "
                  f"(declared {r['after']['declared']}) — "
                  f"{'MATCH' if r['after']['computed'] == r['after']['declared'] else 'still off'}")
        else:
            print("  SUGGESTION : none — no mechanical edit closed the row")
            for d, b, c in r["tried"][:6]:
                print(f"      tried {d} -> computed {c}")
        print()

    out = os.path.join(CORPUS, "amendments.json")
    with open(out, "w") as fh:
        json.dump(results, fh, indent=1)
    print(f"wrote {out}")


if __name__ == "__main__":
    main()
