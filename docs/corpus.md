# What 36 published patterns did to the parser

Four hand-picked patterns said 96% verified and zero false alarms. Thirty-six
published patterns written by other people said **31%**.

That gap is the most important number in this project. The four goldens were
not a sample — they were the patterns I had already fitted the parser to. Every
wrong version of the parser looked fine against them.

## The corpus

36 free patterns harvested from the web: amigurumi, baby cardigans, hats,
granny squares, lace shawls, doilies. Stored verbatim in `corpus/`, with the
source URL in `tools/queue*.json`. One more (`ami-teddy-brackets`) came from
Edd directly rather than the harvester, so it has **no source URL recorded** —
that is a real gap in provenance, not an oversight in the manifest.

37 patterns total now. Tooling:

- `tools/harvest.py` — fetch a page, pull the instruction block, save the text
- `tools/run-corpus.py` — per-pattern: rows parsed, rows comparable, agreement
- `tools/diagnose.py` — group disagreeing rows by structural shape so the
  dominant failure class is visible instead of guessing from one example
- `tools/suggest.py` — for each root disagreement, propose the smallest edit
  that closes the row, and verify it through the real parser in full file
  context (writes `corpus/amendments.json`)

## The numbers

| | |
|---|---|
| patterns | 37 |
| rows parsed | 1420 |
| rows with a printed count (comparable) | 592 (42%) |
| agree with the pattern's own count | 587 (**99.2%**) |
| disagree | 5 |
| patterns with nothing checkable | 18 |

Both directions matter:

- **42% comparability is still a ceiling on the product.** Most parsed
  rows carry no printed count, so the app can only say "as printed" for them.
  Lace, shawls and doilies are almost entirely made of such rows.
- **5 disagreements is the real problem.** Each one is the app telling a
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

Spelled-out stitch names — 3 of the 36 patterns (121 lines) write
"single crochet" instead of "sc". Same expansion as the abbreviations, but it
is a whole house style, not a one-off: those patterns were 0% readable before
and are now fully comparable.

The asterisk group written from the repeat instruction's own asterisks:

- `*sc in next stitch, inc*, repeat from* to* 3 times` — the closing `*`
  belongs to "from* to*", so the group normaliser ate it and the count read
  `undefined`. The repeat phrase now normalises to plain `repeat x N` first.
- `*sc in next stitch, inc* (18 stitches)` — no multiplier at all, so the group
  was left as raw asterisks and the flat scan counted one pass. It now repeats
  to fill the row below.
- `*sc in each of next 6 stitches, dec*, repeat x 2,` — a comma between the
  group and its multiplier defeated the capture.
- inside a group, `next 6 stitches` — the group scanner accepted `sts?` but not
  `stitches`, and `each of the` but not `each of next`.
- `SC in 2nd CH from hook and in each CH to end. (45 sts)` — the chain length
  was given earlier in the pattern, so the foundation row never fired and read
  as 1. It now takes the declared count as the chain length; the arithmetic
  (chain minus skipped, plus one) is still ours.
- `Ch 2, 6 sc in second ch from hook` — a ring start, not a 2-stitch chain
- `2 CH, 6 SC in second CH from hook` — same, number first
- `sc in each st around. (72) Attach the safety eyes between Rnds 17 and 18` —
  assembly prose after the count was read as part of the row (99 for a 72-row)

Counts in square brackets — a whole second house style:

- `Rnd 1: 6 sc in mr [6]` / `sc in all 54 st [54]` — the count reader knew
  parentheses only, so `declared` was null on EVERY row and a completely
  correct 46-round teddy reported "not sure" from row 1 down. Worse than a
  wrong answer: a pattern that looks unchecked rather than wrong. Same reader
  now accepts `[N]`, and a bracket stripper stops a totals bracket being read
  as a repeat group with no multiplier.
- `inc in all 6 st` / `sc in all 54 st` — the "all" quantifier was accepted
  for flat rows only. An increasing row fell through to the counted-row rule
  and claimed the width hadn't changed (6 for a 12-stitch round).

## What is still wrong, and why I stopped

5 disagreements remain. They are not one bug — four distinct causes:

- **A genuine typo in the published pattern** — `* 1 INC, 11, * repeat 2 times
  (26)` omits the stitch name on the 11. The parser cannot know that, and
  guessing would be inventing. Reporting "doesn't add up" is correct here.
  (ami-bunny R6 is a cascade from this — it is correct on its own.)
- **Partial final repeats** — `3 sc, inc, 6 sc, inc repeat 7 times` declaring
  64 from 56 requires the last repeat to be short, which the wording does not
  say. Left as a disagreement rather than special-cased.
- **A wrong total in the published pattern** — `hat-earflap` R5 reads
  `Sc2tog, 1 sc in the next st, sc2tog, ch 1, turn. [2 sc]`, which works 3
  stitches. Three sibling earflaps on the same page print `[3 sc]` for the
  identical row. This one only became visible when `[N]` brackets started
  being read — it was never checked before.

The fourth was `*2 HDC, HDC x4* repeat around (72)`: the elided reading needs
"in next st" and, at 60 stitches, both readings divide evenly (72 and 75), so
the row beneath could not decide. The declared count now arbitrates — it is
only used to choose between two readings that both divide, never to supply the
answer.

## Suggested amendments (goals, never applied)

`tools/suggest.py` turns a root disagreement into a concrete proposed edit and
then **proves it with the parser**, so the recommendation is arithmetic rather
than opinion:

```
$ python3 tools/suggest.py
ami-bunny.txt line 19  (row 5)
  as printed : * 1 INC, 11, * repeat 2 times (26)
  computes   : 4 vs declared 26   [+22]
  SUGGESTION : * 1 INC, 11 SC, * repeat 2 times (26)
  why        : missing stitch name on '11' -> '11 SC'
  verified   : parser now gives 26 (declared 26) — MATCH

ami-pumpkin-hat.txt line 9  (row 9)
  as printed : 3 sc, inc, 6 sc, inc repeat 7 times. (64)
  computes   : 61 vs declared 64   [+3]
  SUGGESTION : 3 sc, inc, 6 sc, inc repeat 7 times, 3 sc. (64)
  why        : dropped trailing segment matching the row's own head '3 sc'
  verified   : parser now gives 64 (declared 64) — MATCH
```

Both amendments were checked through the **whole file**, not the single row:
bunny goes 3 bad rows → 0 (its two cascades resolve with it), pumpkin 1 → 0.
A suggestion that fixes one row and breaks a row further down would be worse
than none, so that check is part of the tool, not a manual step.

The pumpkin finding sharpens the "partial repeat" entry above: the row is not
ambiguous, it has a **dropped segment**. Rnd 7 of the same pattern is written
`..., inc repeat 5 times, 3 sc.` and Rnd 9 lost its `, 3 sc` — with it, 7
repeats from 56 close at exactly 64. Still an authoring error, still reported
rather than assumed, but now it comes with the exact missing token.

Nothing here is applied automatically. The parser's job stays reporting; a
suggestion is a human's reading of the pattern, written down once and
machine-checked so it is not guesswork.

## The lesson, written down because I got it wrong twice

**Never validate this parser against patterns I wrote myself.** The first time
it was made-up test data. The second time it was four real patterns that had
already been used to develop the parser, and they reported 96% with zero false
alarms right up until 36 other people's patterns were tested — at which point
it was 31%.

A parser at 100% on its own training set is not evidence. The corpus is.
