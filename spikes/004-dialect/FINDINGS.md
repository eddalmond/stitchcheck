# Spike 004 — Dialect detection

**Question:** can we tell US from UK automatically, and is it safe to try?

**Verdict: yes, with one honest hole.** Detection is decisive where vocabularies
differ, and *correctly refuses to guess* where they don't. That refusal is the
feature, not the limitation.

**Prototype:** `detect.py` — Python, throwaway. Shipping code is TypeScript in
`packages/core`. This exists to test the claim, not to become the implementation.

---

## The claim being tested

A wrong dialect guess **cannot produce wrong stitch counts**. US `sc` and UK `dc`
are both `consume 1, produce 1`. Only the *name* and the *rendered height* differ.
So detection mislabels the picture; it never corrupts the numbers.

That's why auto-detection is safe to ship at all. If the arithmetic differed by
dialect, we'd have to ask every time.

---

## Method

Score **unambiguous** tokens only. `dc`, `tr`, `inc`, `dec`, `ch` are shared
spellings and prove nothing.

| Token | Dialect | Note |
|---|---|---|
| `sc`, `hdc`, `sl st` | US only | not UK terms |
| `htr`, `dtr`, `ss` | UK only | not US terms |
| `dc`, `tr` | **neither** | same spelling, different stitch |

Counts are stripped before tokenising so `(21 sts)` can't pollute the vocabulary.

## Results

| Case | Detected | Basis | Correct? |
|---|---|---|---|
| `sample-pattern-01` (real, US) | US, score 37 (`sc` ×37) | detected | ✓ |
| `sample-01-uk` (proper transposition) | none | **ambiguous** | ✓ — genuinely unknowable |
| `sample-01-uk` + one `ss` | UK, score 1 | detected | ✓ |
| flat `dc`-only scarf | none | **ambiguous** | ✓ |
| mixed `sc` + `htr` | US (3 vs 1), `conflict: true` | detected | ✓ flagged |

**Key result: the UK transposition of Emma's own pattern is undetectable.** It's
37 `dc` with no `sc`/`hdc`/`ss` anywhere — and that text is *identical* to a US
pattern written entirely in `dc`. There is no information in the string that
separates them. Any tool claiming otherwise is guessing.

---

## Bug found (and it matters for the real parser)

The first transposition I wrote was `text.replace(" sc ", " dc ")`. The detector
then scored the "UK" pattern as **US with confidence** — 2 stray `sc` survived:

```
Rnd 3: Sc, inc, dc 3, inc, dc 2
       ^^ leading position, capital S, comma after
```

`" sc "` needs a space either side. `Sc,` has neither on the left and a comma on
the right.

**Not a spike artefact — a parser-class bug.** Any token substitution done on
padded substrings instead of word boundaries will silently mangle patterns that
begin a sentence with a stitch name, and crochet patterns do this constantly
(`Sc in each st`, `Dec, sc 3, dec`).

**Rule for implementation:** transform on `\b` boundaries with case handling,
never on space-padded strings. The corrected `to_uk()` in `detect.py` shows it.

This also produced the worst possible failure mode in the first run: confidently
wrong rather than honestly unsure. Worth remembering — **the detector must never
report `detected` from a small count of ambiguous-position tokens.** A score of 2
from stray matches should widen, not decide.

## Second bug (spike hygiene)

`detect.py` originally executed its test cases at import time. Importing it to
reuse `tokenise()` re-ran everything and printed the cases again mid-inspection,
which briefly made it look like a transposition produced tokens it didn't.
Guarded with `if __name__ == "__main__"`. Minor, but it cost two rounds of
confusion — always guard spike scripts.

---

## Design consequences

1. **Auto-detect on paste, always** — cheap, and wrong guesses cost nothing numeric.
2. **Show the evidence, not just the verdict:** `Reading as US — found sc, hdc`.
   The evidence list is what makes the banner checkable rather than mysterious.
3. **A single unambiguous token decides.** One `ss` flipped 37 `dc` from ambiguous
   to UK. Rare tokens are high-information.
4. **`dc`-only is the common hard case, not an edge case.** Most flat patterns are
   `dc`. Emma will meet this early, so the ambiguous banner is a primary UI state,
   not an error path.
5. **Sticky manual override.** If she flips it, detection stops touching that paste.
   Silent re-detection on the next keystroke is what makes auto-detect maddening.
6. **Low-confidence guard:** don't report `detected` on a single stray match that
   could be OCR noise, a typo, or a mixed pattern. Below a threshold → ambiguous.

---

## Open

- Threshold for "enough evidence to decide". Current prototype decides on 1. One
  `ss` out of 37 stitches felt right in the sample, but a single token in a 200-line
  pattern may deserve a `detected` + `conflict` flag instead.
- Should the dialect also be inferred from the *source* (Pinterest vs UK blog)?
  No evidence yet; don't build it.
- Mixed-dialect patterns are probably transcription errors, not real intent. Worth
  surfacing as "this pattern mixes US and UK terms — likely a copy-paste error in
  the source" rather than silently picking a side.
