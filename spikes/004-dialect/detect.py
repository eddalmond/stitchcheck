#!/usr/bin/env python3
"""Dialect detector prototype — proves the scoring approach against real text.

Not the shipping implementation (that's TypeScript in packages/core).
This exists to test the *claim*: that vocabularies are separable enough
for detection to be safe, and that the dc-only case is genuinely ambiguous.
"""
import re
import sys
from collections import Counter

# Tokens that only exist in one dialect. Presence is decisive.
US_ONLY = {"sc", "hdc", "sl st", "slst"}
UK_ONLY = {"htr", "dtr", "ss"}

# Shared spellings, different meanings. Neither proves anything.
# dc: US double crochet == UK treble. tr: US treble == UK double treble.
SHARED = {"dc", "tr", "inc", "dec", "ch", "turn", "sts", "st"}


def strip_counts(text: str) -> str:
    """Remove parenthetical stitch counts so they can't pollute vocab."""
    return re.sub(r"\([^)]*\bsts?\b[^)]*\)", " ", text)


def tokenise(text: str) -> Counter:
    """Pull candidate abbreviations. Deliberately loose."""
    text = strip_counts(text.lower())
    toks = Counter()
    # multi-word first so 'sl st' isn't counted as 'st'
    for m in re.finditer(r"\bsl\s*st\b", text):
        toks["sl st"] += 1
    text = re.sub(r"\bsl\s*st\b", " ", text)
    for m in re.finditer(r"\b[a-z]{1,4}\d?tog\b|\b[a-z]{2,4}\b", text):
        toks[m.group(0)] += 1
    return toks


def detect(text: str) -> dict:
    toks = tokenise(text)
    us_hits = {t: n for t, n in toks.items() if t in US_ONLY}
    uk_hits = {t: n for t, n in toks.items() if t in UK_ONLY}
    us_score = sum(us_hits.values())
    uk_score = sum(uk_hits.values())

    if us_score and uk_score:
        # Genuinely mixed. Majority wins but must be flagged.
        winner = "US" if us_score >= uk_score else "UK"
        return {
            "dialect": winner,
            "basis": "detected",
            "conflict": True,
            "us_score": us_score,
            "uk_score": uk_score,
            "us_evidence": us_hits,
            "uk_evidence": uk_hits,
        }
    if us_score:
        return {"dialect": "US", "basis": "detected", "conflict": False,
                "us_score": us_score, "uk_score": 0,
                "us_evidence": us_hits, "uk_evidence": {}}
    if uk_score:
        return {"dialect": "UK", "basis": "detected", "conflict": False,
                "us_score": 0, "uk_score": uk_score,
                "us_evidence": {}, "uk_evidence": uk_hits}
    # Only shared tokens. We cannot know. Say so.
    shared_seen = {t: n for t, n in toks.items() if t in SHARED}
    return {
        "dialect": None,
        "basis": "ambiguous",
        "conflict": False,
        "us_score": 0,
        "uk_score": 0,
        "us_evidence": {},
        "uk_evidence": {},
        "shared_evidence": shared_seen,
    }


PANELS_BEARD = open("/home/edd/clawd/projects/stitchcheck/docs/sample-pattern-01.md").read()
# the verbatim block only
start = PANELS_BEARD.index("```\n", PANELS_BEARD.index("## Verbatim"))
start = PANELS_BEARD.index("\n", start) + 1
end = PANELS_BEARD.index("```", start)
REAL_US = PANELS_BEARD[start:end]


def to_uk(text: str) -> str:
    """Transpose US -> UK properly, on word boundaries, any case, any position.

    Learned the hard way: naive ' sc ' replacement misses 'Sc,' at the start of
    a segment (no leading space, capital S, comma after). Any future
    implementation must transform on token boundaries, not on padded substrings.
    """
    def repl(m: re.Match) -> str:
        word = m.group(0)
        return "dc" if word.islower() else ("Dc" if word == "Sc" else "DC")
    return re.sub(r"\bsc\b", repl, text, flags=re.IGNORECASE)


UK_TRANSPOSED = to_uk(REAL_US)

FLAT_DC = """Row 1: ch 31, dc in 2nd ch from hook (30 sts), ch 1, turn.
Row 2: dc in each st (30 sts), ch 1, turn.
Row 3: dc 4, inc, dc 24 (31 sts), ch 1, turn."""

MIXED = """Row 1: ch 21, sc in 2nd ch from hook (20 sts), ch 1, turn.
Row 2: sc 4, htr 12, sc 4 (20 sts), ch 1, turn."""

cases = [
    ("sample-pattern-01 (real, US)", REAL_US),
    ("sample-01-uk (proper transposition)", UK_TRANSPOSED),
    ("sample-01-uk + one 'ss'", UK_TRANSPOSED + "\nJoin with ss."),
    ("flat dc-only scarf", FLAT_DC),
    ("genuinely mixed sc + htr", MIXED),
]


def main() -> None:
    for name, text in cases:
        r = detect(text)
        print(f"\n=== {name} ===")
        print(f"  dialect: {r['dialect']}   basis: {r['basis']}   conflict: {r['conflict']}")
        print(f"  scores:  US={r['us_score']}  UK={r['uk_score']}")
        if r["us_evidence"]:
            print(f"  US evidence: {dict(sorted(r['us_evidence'].items(), key=lambda x: -x[1]))}")
        if r["uk_evidence"]:
            print(f"  UK evidence: {dict(sorted(r['uk_evidence'].items(), key=lambda x: -x[1]))}")
        if r.get("shared_evidence"):
            print(f"  shared only: {dict(sorted(r['shared_evidence'].items(), key=lambda x: -x[1])[:5])}")


if __name__ == "__main__":
    main()
