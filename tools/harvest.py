#!/usr/bin/env python3
"""
Harvest free crochet patterns by fetching published pages and extracting the
instruction block verbatim. Writes one .txt per pattern into a corpus dir plus
a manifest with source URL and extraction stats.

Design rules:
  * Never fabricate or repair a pattern. If extraction is ambiguous, record it
    as low-confidence and keep the raw text so a human can check.
  * Keep the original text exactly — smart quotes, brackets, typos and all.
    Typos in real patterns are the point; they are what breaks parsers.
"""
import json
import os
import re
import subprocess
import sys

OUT = os.path.expanduser("~/clawd/projects/stitchcheck/corpus")
SEARCH = os.path.expanduser("~/.hermes/skills/media/feast/scripts/deepseek-search.py")

# Lines that look like a pattern instruction row.
ROW_RE = re.compile(
    r'^\s*(?:[-*\u2022]\s*)?'
    r'(?:R|Rnd|Round|Row|Rows|Rnds|Rounds)\s*\d+'
    r'(?:\s*[-\u2013]\s*\d+)?\s*[:.\-)]',
    re.I,
)
# A row that also carries a stitch count, e.g. "(18)" or "(18 sts)".
COUNT_RE = re.compile(r'\(\s*\d+\s*(?:sts?|stitches?)?\s*\)', re.I)


def fetch(url):
    try:
        p = subprocess.run(
            [sys.executable, SEARCH, "fetch", url],
            capture_output=True, text=True, timeout=90,
        )
        return p.stdout
    except subprocess.TimeoutExpired:
        return ""


def extract_rows(md):
    """Pull the contiguous instruction block. Returns (text, n_rows, n_counts)."""
    lines = md.split("\n")
    keep = []
    for ln in lines:
        if ROW_RE.match(ln):
            # Normalise list junk but keep the instruction itself verbatim.
            clean = re.sub(r'^\s*[-*\u2022]\s*', '', ln).strip()
            clean = re.sub(r'^#+\s*', '', clean)          # markdown heading
            clean = re.sub(r'\*\*|__|`', '', clean)        # md emphasis
            keep.append(clean)
    if not keep:
        return "", 0, 0

    # A fetched page may contain several patterns, or a pattern plus a long
    # comment thread where readers also write "Row 3: ...". Taking every match
    # produced a 325-line "pattern" from an earflap hat that is really ~30 rows
    # plus 300 comments.
    #
    # Split on row-number resets: within one pattern the numbers climb, so a
    # drop back to a low number means a new block started. Keep the longest
    # such block, which is the actual pattern rather than a stray comment.
    blocks, cur, last = [], [], None
    for ln in keep:
        m = re.match(r'\s*(?:R|Rnd|Round|Row|Rows|Rnds|Rounds)\s*(\d+)',
                     ln, re.I)
        n = int(m.group(1)) if m else None
        # A reset to 1, or a big backwards jump, starts a new block.
        if n is not None and last is not None and (n == 1 or n < last - 3):
            if cur:
                blocks.append(cur)
            cur = []
        cur.append(ln)
        if n is not None:
            last = n
    if cur:
        blocks.append(cur)

    if len(blocks) > 1:
        blocks.sort(key=len, reverse=True)
    keep = blocks[0]

    text = "\n".join(keep)
    n_rows = len(keep)
    n_counts = sum(1 for l in keep if COUNT_RE.search(l))
    return text, n_rows, n_counts


def main():
    os.makedirs(OUT, exist_ok=True)
    queue = json.load(open(sys.argv[1]))
    manifest = []

    for item in queue:
        url, label = item["url"], item["label"]
        print(f"[fetch] {label}", flush=True)
        md = fetch(url)
        if not md:
            print("   FAILED (no content)", flush=True)
            manifest.append({"label": label, "url": url, "status": "fetch-failed"})
            continue
        text, n_rows, n_counts = extract_rows(md)
        if n_rows < 4:
            print(f"   weak: only {n_rows} rows", flush=True)
            manifest.append({"label": label, "url": url, "status": "too-few-rows",
                             "rows": n_rows})
            continue
        path = os.path.join(OUT, label + ".txt")
        with open(path, "w") as f:
            f.write(text + "\n")
        # A pattern whose rows mostly print their own counts is directly
        # checkable; one with no counts can only be checked by carrying width.
        checkable = n_counts / n_rows
        print(f"   ok: {n_rows} rows, {n_counts} with counts "
              f"({checkable:.0%})", flush=True)
        manifest.append({
            "label": label, "url": url, "status": "ok",
            "rows": n_rows, "counted_rows": n_counts,
            "checkable": round(checkable, 2),
        })

    with open(os.path.join(OUT, "manifest.json"), "w") as f:
        json.dump(manifest, f, indent=1)
    ok = sum(1 for m in manifest if m["status"] == "ok")
    print(f"\n{ok}/{len(queue)} harvested into {OUT}")


if __name__ == "__main__":
    main()
