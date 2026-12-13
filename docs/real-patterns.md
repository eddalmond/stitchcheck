# What real published patterns actually look like

**Date:** 2026-12-13
**Method:** pulled four patterns off the open web and ran the parser against
them, unmodified. Three new ones plus Emma's original.

| Pattern | Style | Rows | Verified before | Verified after |
|---|---|---|---|---|
| Frost Lace Angel | joined rounds, chain spaces, multi-piece | 8 | 0 (0%) | **7 (88%)** |
| Amigurumi Dragon | continuous spiral, `(x)` multipliers, magic ring | 88 | 0 (0%) | **82 (93%)** |
| Dino Hat | **multi-size** in parentheses, joined rounds, BLO | 22 | 0 (0%) | **21 (95%)** |
| Emma's beard + panels | rows + rounds, US terms | 36 | 36 (100%) | **36 (100%)** |
| **Total** | | **154** | | **146 (95%)** |

Before this: **0% on real patterns other than Emma's.** Everything the app
"knew" had been fitted to one pattern. Ninety lines of public crochet exposed
eleven separate defects, none of them in the arithmetic.

## The lesson, stated plainly

Emma's pattern is one shape. It happened to use "Row", `(19 sts)`, and no
multipliers. Every one of those choices was load-bearing in the parser, by
accident. The arithmetic was right the whole time; the *reading* was fitted.

This is why the turning-chain work felt hard. It was not hard. The hard part
was that I could not tell a correct parser from an overfitted one using one
sample. Now I can.

## Defects found, in the order they were found

### 1. "Round" was not recognised at all
The row-label regex was `Rows?|Rnds?`. `Rnd` matches, `Round` does not —
`Rnds?` means "Rnd" with an optional s. Every line of the dragon and the angel
was silently classified as prose. **88 rows became 5.**

This is the worst class of bug in this codebase: not a wrong number, a
*confident silence*. The app said nothing about 83 rows and looked fine.

### 2. Declared counts only matched `(19 sts)`
Real patterns write `(6)`, `(12 sc)`, `(24 sts)`, `(6 dc posts, 5 ch-1 sps)`,
and `(6, 8)`. The one Emma used is the rarest on the open web. Amigurumi
essentially never writes "sts".

### 3. Counts in the middle of a line were missed
`Ch 32, dc in 3rd ch from hook (30 sts), ch 3, turn.` — the count is mid-line,
not trailing. Anchoring to end-of-line lost it.

Caught by my own turning-chain tests failing after a later change, which is
the tests doing their job for once.

### 4. Every parenthetical was stripped as a "remark"
The line `text.replace(/\([^)]*\)/g, ' ')` was intended to drop
`(counts as dc)`. It also deleted `(sc, inc)` — the arithmetic. **This is why
amigurumi was unparseable.**

Parentheses in crochet mean at least five different things:

- `(sc, inc) x6` — a repeat group. Arithmetic.
- `(counts as dc)` — the chain is a real stitch. Arithmetic.
- `(6, 8)` — one count per size. Arithmetic, per size.
- `(make 2)` / `(note)` — instruction. Ignore.
- `(19 sts)` — the declared total. Counted elsewhere.

Now classified explicitly, not blanket-stripped.

### 5. No concept of a repeat group
`(sc 2, inc) x6` is a sub-expression, not a flat stitch list. A group is
counted once then multiplied. The evaluator had no such notion — it summed
every token it could see and multiplied the total by the tail multiplier,
which is wrong whenever a group sits beside other stitches.

### 6. "Inc around" read as a single increase
`Inc around.` means one increase in *every* stitch: width doubles.
`Dec around.` halves it. Both were read as literal single stitches, so a
correct amigurumi head "failed" on rounds 3, 5, 7, 9... — five false errors
on a perfect pattern, which is the exact failure mode this app exists to
avoid.

### 7. "2 sc in each st around" returned the width unchanged
Fell into the generic `in each st` branch before reaching any increase logic.

### 8. "Rep from to around" — a broken sentence in the published pattern
The dino hat literally reads `Sc 1, 2 sc in next st. Rep from to around.`
There is no asterisk for it to refer back to. The text is damaged in the
original. It means "repeat the segment until you're back where you started",
and the only way to resolve it is from the row below: segment consumes 2,
row has 30, so 15 repeats.

Worth noting: **published patterns contain typos and broken cross-references.**
A validator that errors on those is useless. This one derives the count and
compares.

### 9. Multi-size, and why it is the interesting one
`Work 6 (6, 8) sc` — three sizes in one line. Reading the first number and
ignoring the rest is not lazy, it is *dangerous*: it validates the pattern
against one size and reports a pass.

The fix is a size vector carried down the section, evaluated per size, with a
row marked `matches` only when **every applicable size** agrees. One agreeing
size proves nothing.

### 10. Dashes are data
`(-, -, 64)` does not mean "64". It means: this round exists for the third size
only. The newborn and baby sizes skip it. Collapsing the dashes and keeping
`[64]` shifts every subsequent number onto the wrong size. Positions must be
preserved as `null`.

### 11. Chain spaces are counted in posts, not stitches
`Ch 5 (counts as dc + ch 2), dc in next dc, [ch 2, dc in next dc] 3 times`
declares `(6 dc posts, 5 ch-2 sps)`. The chain spaces are open fabric, not
stitches. Summing every operator gives 7, which is precise and meaningless.
The pattern tells you the unit in its own declaration — posts.

## The one arithmetic bug found

**A counted starting chain adds a stitch. A turning chain does not.**

- `Ch 3 (counts as dc), then work 11 dc into the ring` → **12**. The chain is
  a real dc.
- `dc across` on row 2 → same width as row 1. The turning chain *stands in*
  for the first stitch, it does not add one.

These are the same words describing opposite arithmetic, and the only signal
is whether the pattern says "counts as". Getting the first case wrong made a
correct angel pattern look one stitch short on round 1.

## What is still not understood, and stays honest

Six rows out of 154 are not verified, and I have not forced them:

- **Dragon belly patch** (2 rows): an oval worked around both sides of a
  foundation chain. `Ch 7. Sc in the 2nd ch, sc in the next 4, 3 sc in the
  last, then working along the other side...` This is a genuinely unusual
  construct — a chain worked in the round — and I would rather mark it
  `as printed` than guess at it.
- **Dragon wings** (3 rows): `Make a magic ring, ch 3, 6 dc into the ring,
  do not join, turn` — a flat piece started from a ring. Rare.
- **Dino hat round 22** (1 row): `Hdc in blo of each st around` — back loop
  only. The stitch count is clearly unchanged; my filler-stripper doesn't
  recognise `blo` yet.

All six show as `as printed` or `not sure`. That is the correct answer. A
parser that claims 100% on patterns it has never seen is lying, and the whole
design premise is that it never lies about what it checked.

## Regression tests added

- `app/test-golden.js` — runs all four patterns, reports verified / as-printed
  / not-sure / mismatch honestly. Run this before and after any parser change.
- `app/test-turning-chain.js` — 25 assertions, both dialects, plus Emma's
  pattern as a canary.
- Golden files under `golden/`, unmodified source text with attribution and a
  note on what makes each one hard.

## Rule going forward

**Never validate the parser against a pattern I wrote myself.** Every wrong
version of this parser looked fine against made-up input. It took public
patterns — written by other people, for other purposes, with their own typos —
to find out what it could not read.

---

## Trust metrics — the numbers that actually decide adoption

Row coverage answers "how much did you check?". A crocheter's actual questions
are different:

1. **If I go wrong, will it tell me?** — recall
2. **If I'm right, will it leave me alone?** — precision, i.e. no false alarms

A tool with 60% coverage and zero false alarms is useful. A tool with 95%
coverage that cries wolf once is finished, because she stops believing it.
Precision matters more than coverage, and coverage is the easier number to
quote, which is why I quoted it first. That was the wrong instinct.

Method (`app/trust-metrics.js`): take each real pattern, corrupt one declared
count at a time (±1), and check that exactly that row is flagged. Run the
uncorrupted patterns too — any flag there is a false alarm.

**Results:**

| Metric | Result |
|---|---|
| False alarms on correct patterns | **0** |
| Corrupted-row detection (recall) | 118/124 (95%) |
| Corruptions flagged on exactly one row | 104/118 (88%) |
| Corruptions that cascaded to later rows | 14/118 |

**The 6 misses are all rows the parser never claimed to verify** — the dragon's
belly patch (2) and wing row 2 (1), counted ±1 each way. It prints "as printed"
there rather than a number, so a wrong number cannot be *detected* but is also
never *endorsed*. That is the correct trade: silence, not a false pass.

**The cascade number is the one to watch.** When a row's count changes, every
downstream row that carries width is now wrong too — legitimately, because it
is. Those 14 are not collateral errors, they are consequences. But it means the
UI must lead with the *first* flagged row, or Emma sees twelve errors for one
mistake and concludes the tool is broken.

**Still not measured: style-class behaviour.** I know the dino hat scores lower
than the dragon. I have not established whether the cause is "multi-size",
"garments", or "patterns that omit counts" — three hypotheses I have not
separated. With four patterns I cannot, and I should not guess at which it is.
