# Spike 001 — Real pattern analysis (Emma's example)

**Date:** 2026-12-13
**Status:** COMPLETE
**Verdict:** INVALIDATES several v5 assumptions. See consequences below.

## The pattern

A two-panel + beard amigurumi-style piece. Panels are worked in **rows**; the beard is worked in **rounds** starting from a magic ring, then flattened and joined.

**Critical observation: it uses US terms** — `sc`, `inc`, `dec`, MR. Emma uses UK terms. `sc` doesn't exist in UK crochet.

## Result: the pattern is arithmetically CORRECT

Every row and round reconciles. I verified all 24 unique lines by hand after my scripted attempts failed.

### Panels (rows)

| Row | Instruction | In | Out | Declared | Verdict |
|---|---|---|---|---|---|
| 1 | ch 8, sc in each ch from 2nd | — | 7 | 7 | OK |
| 2 | inc twice, sc 3, inc twice | 7 | 11 | 11 | OK |
| 3 | inc twice, sc 7, inc twice | 11 | 15 | 15 | OK |
| 4 | inc, sc 13, inc | 15 | 17 | 17 | OK |
| 5 | inc, sc 15, inc | 17 | 19 | 19 | OK |
| 6 | sc in each st | 19 | 19 | 19 | OK |
| 7 | inc, sc 17, inc | 19 | 21 | 21 | OK |
| 8–14 | sc in each st (×7) | 21 | 21 | 21 | OK |
| 15 | dec, sc 17, dec | 21 | 19 | 19 | OK |
| 16 | sc in each st | 19 | 19 | 19 | OK |
| 17 | dec, sc 15, dec | 19 | 17 | 17 | OK |
| 18 | dec, sc 13, dec | 17 | 15 | 15 | OK |
| 19 | dec twice, sc 7, dec twice | 15 | 11 | 11 | OK |
| 20 | dec twice, sc 3, dec twice | 11 | 7 | 7 | OK |
| 21 | dec, sc 3, dec | 7 | 5 | 5 | OK |

### Beard (rounds)

| Rnd | Instruction | In | Out | Declared | Verdict |
|---|---|---|---|---|---|
| 1 | 6 sc into MR | — | 6 | 6 | OK |
| 2 | *Inc, sc 2, rep from * once more | 6 | 8 | 8 | OK |
| 3 | sc, inc, sc 3, inc, sc 2 | 8 | 10 | 10 | OK |
| 4 | sc, inc×3, sc 2, inc×3, sc | 10 | 16 | 16 | OK |
| 5 | sc 2, inc×3, sc 5, inc×3, sc 3 | 16 | 22 | 22 | OK |
| 6 | sc 3, inc×3, sc 9, inc×3, sc 4 | 22 | 28 | 28 | OK |
| 7 | sc 5, inc×3, sc 11, inc×3, sc 6 | 28 | 34 | 34 | OK |
| 8 | sc in each st | 34 | 34 | 34 | OK |
| 9 | sc 7, inc×3, sc 14, inc×3, sc 7 | 34 | 40 | 40 | OK |
| 10–15 | sc in each st (×6) | 40 | 40 | 40 | OK |

**This pattern prints counts on every single line.** Which means anchored mode, and it's a genuinely well-written pattern.

---

## What this invalidates

### 1. "Most patterns don't print counts" — not true of this one

v4/v5 built the whole confidence-propagation design around counts being rare. **This example prints `(N sts)` on all 24 lines.** So:

- Anchored mode is not an edge case, it's a real and common mode
- The confidence system is still needed (for unanchored ones), but it isn't the headline
- **Reporting computed counts is still valuable** — but the primary value here is *verifying* the printed ones, which is Mode A

**Revised:** both modes are real. We don't know the ratio. Design for both, lead with whichever Emma's patterns actually are. **This one is Mode A.**

### 2. UK terms vs this pattern's US terms — a genuine problem

Emma says UK. This pattern is US:
- `sc` (UK: `dc`)
- `MR` (magic ring)
- `inc`/`dec` (dialect-neutral)

**A UK-only parser would reject this pattern at row 1.** And this may well be representative — enormous amounts of free crochet content online is US-authored, and Pinterest in particular skews US.

**Decision needed:** is UK-only viable, or do we need dialect detection after all?

My read: **we need both dialects**, but not as a toggle. Detect from the text (`sc` present with no `dc` → US; `htr`/`tr` in UK sense → UK), show what was detected, allow override. A UK crocheter *will* encounter US patterns — that's the entire point of checking patterns from the internet.

`CR003` ("'sc' isn't a UK term") is not a helpful error here. It's the tool refusing to do its job.

### 3. Rounds exist in her patterns

She said "rows", and the panels are rows — but **the beard is rounds**, with `MR`, `*...* repeat from * once more`, and a later "flatten and work through both layers" join. So:

- Rounds support isn't optional; it's in the very first real example
- The row/round split she described was about *her usual* work, not a hard boundary
- **Rnds are structurally different**: no turning chain, joined in a ring, spiralled

### 4. `inc in next N sts` is a construct I didn't model

`Inc in next 3 sts` means: work 2 sc into each of the next 3 stitches. Consumes 3, produces 6, net +3.

My v5 dictionary has only `inc` (1→2). This N-ary form appears 18 times in the beard. It's core, not exotic.

### 5. `dec twice` / `inc twice` — multipliers on operations

`dec twice, sc 7, dec twice` = 4 decreases and 7 sc. The word "twice" is a multiplier, not a separate token. Similarly `*Inc, sc 2, repeat from * once more` = the group runs twice.

My parser assumes one operation per comma-separated element. It breaks on both.

### 6. Instructions are not all stitches

Real lines contain: `In MC,`, `Place a stitch marker in the first and last stitch of row 8.`, `Tie off.`, `Weave ends to the back.`, `Set aside.`, `Stuff lightly.`, `Flatten the top edge and insert hook...`

**Most of the text in a real pattern is prose, not stitches.** A parser that chokes on prose fails immediately. We need to *skip* non-stitch lines and instruction clauses gracefully, not error on them.

### 7. `Rows 8-14` ranges repeat the same body

A range line means "do this 7 times". Width stays constant across the range. Must be modelled as a range, not a single row.

### 8. Foundation chains are a distinct case

`ch 8, starting in 2nd ch from hook, sc in each ch` — the initial `ch 8` produces 8 chains, then 7 usable stitches because you skip the first. And `In MC` is a colour instruction before the chain.

The `(7 sts)` declared confirms the -1. A naive parse of `ch 8` as "8 stitches" would be off by one on row 1 and poison everything downstream.

---

## Consequences for the plan

| v5 assumption | Reality | Action |
|---|---|---|
| UK only | Real patterns are frequently US | **Add US dialect.** Detect + show + override |
| Rows only | This example has rounds | **Add rounds.** Or accept partial coverage and say so |
| Counts are rare | This one has counts on every line | Both modes are real; don't lead with Mode B |
| `inc` is 1→2 | `inc in next N sts` is common | **Add N-ary inc/dec** |
| One op per element | `twice` multipliers, `*...* once more` | **Add multiplier + group repeat** |
| Lines are stitches | Most text is prose | **Skip prose gracefully** |
| One line = one row | `Rows 8-14` ranges | **Range lines** |
| `ch N` = N stitches | Foundation chains skip one | **Foundation chain case** |

---

## Recommendation

**v5's core is right** — parse, compute counts, verify, preview. But the input model was too clean. This example is a *well-written* pattern and it still broke six of my assumptions.

**Revised priority:**

1. **Graceful prose handling** — the tool must never error on "Tie off." This is the difference between usable and not.
2. **Both dialects** — detection, not a toggle; US patterns are unavoidable.
3. **Rounds** — can't claim to check real patterns and fail on a magic ring.
4. **N-ary inc/dec and multipliers** — core vocabulary, not edge cases.
5. Everything else from v5 stands.

**And the honest note:** this pattern is *correct*. So the tool would tell Emma "all 24 lines check out" — which is a real result, but a boring one. The value only shows on bad patterns, or on the counts table when a pattern doesn't print them.

Worth checking with Emma: does she want this to *find errors*, or to *give her the counts*? They're different products and this sample favours the second.
