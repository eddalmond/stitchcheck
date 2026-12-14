#!/usr/bin/env python3
"""
Rebuild corpus/manifest.json from what's actually on disk.

The second harvest run overwrote the manifest, leaving 27 entries for files
that no longer existed and silently dropping 20 that did. A manifest that
disagrees with the directory is worse than no manifest — it makes the corpus
look smaller than it is.

Labels come from the files; URLs come from whichever harvest queue has them.
A label with no known source is recorded with an empty url rather than being
invented.
"""
import json
import os

BASE = os.path.expanduser("~/clawd/projects/stitchcheck")
CORPUS = os.path.join(BASE, "corpus")


def main():
    urls = {}
    for qf in ("tools/queue.json", "tools/queue2.json"):
        p = os.path.join(BASE, qf)
        if not os.path.exists(p):
            continue
        for e in json.load(open(p)):
            lb = e.get("label")
            if lb and lb not in urls:
                urls[lb] = e.get("url", "")

    labels = sorted(f[:-4] for f in os.listdir(CORPUS) if f.endswith(".txt"))
    out, missing = [], []
    for lb in labels:
        raw = open(os.path.join(CORPUS, lb + ".txt")).read()
        u = urls.get(lb, "")
        if not u:
            missing.append(lb)
        out.append({"label": lb, "url": u,
                    "chars": len(raw),
                    "lines": len([l for l in raw.split("\n") if l.strip()])})

    json.dump(out, open(os.path.join(CORPUS, "manifest.json"), "w"), indent=1)
    print("entries:", len(out))
    print("no known url:", missing)


if __name__ == "__main__":
    main()
