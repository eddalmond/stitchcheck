# What 36 published patterns did to the parser

Four hand-picked patterns said 96% verified and zero false alarms. Thirty-six
published patterns written by other people said **31%**.

That gap is the most important number in this project. The four goldens were
not a sample — they were the patterns I had already fitted the parser to. Every
wrong version of the parser looked fine against them.

## The corpus

36 free patterns harvested from the web: amigurumi, baby cardigans, hats,
granny squares, lace shawls, doilies. Stored verbatim in `corpus/`, with the
source URL in `tools/queue*.json`. Tooling:

- `tools/harvest.py` — fetch a page, pull the instruction block, save the text
- `tools/run-corpus.py` — per-pattern: rows parsed, rows comparable, agreement
- `tools/diagnose.py` — group disagreeing rows by structural shape so the
  dominant failure class is visible instead of guessing from one example

## The numbers

| | |
|---|---|
| patterns | 36 |
| rows parsed | 1374 |
| rows with a printed count (comparable) | 342 (25%) |
| agree with the pattern's own count | 301 (**88%**) |
| disagree | 41 |
| patterns with nothing checkable | 20 |

Both directions matter:

- **25% comparability is a ceiling on the product.** Three-quarters of parsed
  rows carry no printed count, so the app can only say "as printed" for them.
  Lace, shawls and doilies are almost entirely made of such rows.
- **41 disagreements is the real problem.** Each one is the app telling a
  crocheter their correct pattern is wrong.

## What was actually broken

Every fix was **notation reading**, not arithmetic. The maths engine has been
sound since the turning-chain work; what kept failing was my picture of how
people write patterns.

Prefix counts — the big one:

- `6 sc (6)` computed 1. At row 1 that is the only way to express width, so
  every following row inherited a broken base.
- `(2 sc, inc) x 6` computed 18 instead of 24. Same omission, inside a group.
- `sc x 3` (postfix) was fine; `3 sc` (prefix) was not. Both are common.

Row-wide rules:

- `inc in each st` / `inc every 3rd st` / `dec every 2nd st` were each read as
  ONE stitch instead of applying to a repeat of the row.

Repeat notation, in four flavours that all bind differently:

- `(sc, inc) x 6` — brackets
- `[Sc, inc] x 6` — square brackets
- `* 1 INC, 1 SC * repeat 6 times` — asterisks
- `2 sc, inc repeat 2 times around` — no delimiters at all
- `9 sc, inc 6 times, 9 sc` — multiplier binds to the preceding phrase only

The `repeat` vs `times` distinction is the subtle one. `repeat` scales the whole
list; `times` scales only the unit immediately before it. Conflating them
turned a 30-stitch round into 66, and at one point broke the dragon golden.

Garment shaping:

- `1 dc in each of the first 11 sts` — "first" was not accepted, only "next"
- `1 sc in first 10 sts` — no "each of" and no leading count
- several such phrases per row, only the first was counted

Other gaps:

- `5 rounds sc (30)` — a flat continuation, read as one stitch
- `sc in each round` — "round" not accepted where "st" is
- `invdec`, `bo`, `3dc-bo`, `3dc-bo` — stitches absent from the table
- `Ch 2, 6 sc in second ch from hook` — a ring start, not a 2-stitch chain
- `2 CH, 6 SC in second CH from hook` — same, number first
- `sc in each st around. (72) Attach the safety eyes between Rnds 17 and 18` —
  assembly prose after the count was read as part of the row (99 for a 72-row)

## What is still wrong, and why I stopped

41 disagreements remain. They are not one bug:

- **Cascade rows.** If row 9 is wrong, rows 10-20 are too. One root error can
  produce a dozen "failures".
- **Genuine typos in the published pattern** — `* 1 INC, 11, * repeat 2 times
  (26)` omits the stitch name on the 11. The parser cannot know that, and
  guessing would be inventing. Reporting "doesn't add up" is correct here.
- **Partial final repeats** — `3 sc, inc, 6 sc, inc repeat 7 times` declaring
  64 from 56 requires the last repeat to be short, which the wording does not
  say. Left as a disagreement rather than special-cased.
- **Multi-size declarations** and sleeve/armhole shaping, which are the hardest
  subset and the least represented in the corpus.

## The lesson, written down because I got it wrong twice

**Never validate this parser against patterns I wrote myself.** The first time
it was made-up test data. The second time it was four real patterns that had
already been used to develop the parser, and they reported 96% with zero false
alarms right up until 36 other people's patterns were tested — at which point
it was 31%.

A parser at 100% on its own training set is not evidence. The corpus is.
