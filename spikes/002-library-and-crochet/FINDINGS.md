# Spike 002 — Library evaluation + crochet pivot

**Date:** 2026-12-13
**Status:** COMPLETE

## Verdict: `@knitting-tools/core` is INVALIDATED for our use case

Not because it's bad — because it solves the *opposite* problem.

### What it does well

- **Parses real written notation properly.** `k2, k2tog, yo, k3` → correct AST. Critically, `k2tog` resolves to `{type:'decrease', variant:'k2tog'}`, not `k2` + `tog`. That's the hard bit done right.
- Handles `*...* to end`, `[k1]s`, `(k2 p2)` groups, edge repeats.
- Exposes shaping: `shapeRow`, `compileShapingDsl`, even distribution of increases/decreases.
- Reasonably sized (136K), zero transitive bloat (one dep), TypeScript types.

### Why it's wrong for StitchCheck

Its compile functions **reshape the row to fit the stitch count**. That's a garment-design feature. It's the opposite of validation.

Measured, not assumed:

| Input | Width | Result | What should happen |
|---|---|---|---|
| `k3 k2tog k1` | 6 | `[k3, k2tog, k1]` ✓ | correct, passes |
| `k7` | 6 | `[{"count":6,"type":"knit"}]` | **should error: works 7 over 6** |
| `k1` | 10 | `[{"count":1,"type":"knit"}]` | **should error: works 1 over 10** |
| `k2 yo k2` | 4 | `[k2, yo, k1]` — **silently dropped a k1** | **should error or flag delta +1** |

The `k2 yo k2` case is the damning one. It didn't report a problem — it **edited the user's pattern** so the arithmetic worked. For a validator, that is the worst possible behaviour: it hides exactly the errors we exist to find.

Confirmed by the API surface: `compileRowDsl(input, totalStitches, { alignment, shaping })`. `alignment: 'left' | 'center' | 'right'` only makes sense if you're fitting content to a fixed width. The library assumes the width is right and the row is wrong. We assume the row might be wrong and the width is a claim to check.

### Disposition

**Do not depend on it.** Write our own parser and verifier. It remains useful as a design reference — its DSL grammar and shaping terminology are worth reading — but the core value (telling you a pattern is wrong rather than making it right) is precisely what it doesn't do.

---

# Crochet findings — this changes the plan significantly

## Finding 1: the space is already occupied

Multiple tools already do crochet stitch-count validation:

- **CrochetMetrics** — pattern math & stitch count auditor. Free, browser-based, no signup. Takes row/round patterns, expands `(sc, inc) x 6` and `*sc 2, inc* rep`, compares against printed counts, flags mismatches. **Also has:** US/UK term toggle, yarn estimator, amigurumi shape generator, row counter, C2C pixel grid.
- **Craftuary** — Chrome extension, "counts the stitches in every round or row (US terms), tells you which printed counts don't add up".
- **YarnUP** — iOS app, "Pattern Error Checker — audits the math row counts, increases, decreases, repeats. Tells you exactly which row is off".

So the *core validator* is a solved, shipped, free product. Building that alone is not worth it.

**What is still open:**
- **Nobody is doing visual preview well.** CrochetMetrics has a C2C pixel grid and an amigurumi *shape* generator, but not "show me the fabric this pattern produces".
- Most are US-first, UK as an afterthought toggle.
- None appear to handle turning chains rigorously — see Finding 2. This is where real patterns break.

## Finding 2: turning chains are the actual hard problem

This is the crochet equivalent of the `k2tog`/`ssk` problem, but worse, because it's genuinely ambiguous in the notation.

Craft Yarn Council, verbatim: *"When working Row 3 and all following rows in single crochet, never count the turning ch-1 as a stitch."*

But for taller stitches, it often *does* count. And the pattern doesn't always say. So:

```
Row 1: ch 31, sc in 2nd ch from hook (30 sc)
Row 2: ch 1, turn, sc across (30)
```

Does the `ch 1` count? No. Does it consume a stitch? No. But:

```
Row 1: ch 16, dc in 4th ch from hook (13 dc)
Row 2: ch 3 (counts as first dc), dc across (13)
```

Here `ch 3` **does** count as a stitch. Same token shape, different semantics — determined by stitch height and by whether the pattern says so.

**Implication:** a correct crochet verifier needs a per-pattern (or per-row) turning-chain convention, defaulting to "does not count" for sc and "counts" for taller stitches, and flagging when a pattern is inconsistent about it. That's a real modelling decision, not a parsing detail.

## Finding 3: US/UK is not a display preference, it's a correctness switch

| Abbrev | UK | US |
|---|---|---|
| `sc` | — | single crochet |
| `dc` | double crochet | single crochet |
| `htr` | half treble | — |
| `hdc` | — | half double crochet |
| `tr` | treble | double crochet |
| `dtr` | double treble | treble |

`dc` in a UK pattern and `dc` in a US pattern are **different stitches with different heights and different yarn consumption**. A parser that guesses silently produces wrong results for half its users — and the error is invisible because the count often still adds up for single-row checks.

**Non-negotiable:** dialect flag, set before parse, shown prominently in the UI. Default should be inferred from the source if possible, but always displayed and overridable.

## Finding 4: crochet's algebra is different from knitting's

Knitting rows are a 1D fold: each stitch consumes N from the previous row. Clean.

Crochet doesn't work that way:
- **Rounds** vs **rows** — different joining semantics
- **Turning chains** consume nothing from the previous row but may or may not produce a stitch
- **Working into chains** — `sc in 2nd ch from hook` means the foundation chain is a separate object
- **`in same st`** — increases happen *inside* an existing stitch, not between stitches
- **Amigurumi spirals** — continuous rounds, no join, marker-based counting
- **Skipped stitches** — `skip 2 sts` consumes without producing, and is often implicit in shaping

So the verifier is **not** a port of Purl's `rowState` model. It's a related but distinct algebra. Purl is knitting-only and doesn't transfer.

---

## Revised recommendation

Crochet-first is viable, but the plan changes shape:

1. **Do not build a stitch-count validator as the headline feature.** Free tools already do it well. Match it, don't lead with it.
2. **Lead with visual preview** — the genuine gap. Nobody shows you what the pattern makes.
3. **Own turning chains and dialect handling** — where existing tools are weakest and where real patterns actually break.
4. **Build our own parser.** The library truncates rather than validates.

This is a better product than the knitting version, because the validation layer is commodity and the visual layer is not. But it's also a product with established free competition, which we didn't have before this spike. That needs to be a conscious decision, not a surprise later.

## Open questions for Emma (blocking)

1. **Does she currently use any of these tools?** If she uses CrochetMetrics and it's fine, we need to know what's missing — not rebuild it.
2. **UK or US terms?** (She's in Leeds, so probably UK — but many UK crocheters learned from US YouTube and use US terms.)
3. **Rows, rounds, or amigurumi?** These are three different verifiers. Amigurumi (spiral rounds) is the most common modern use case and the most different.
4. **What actually goes wrong for her?** Does she lose count, find errors in published patterns, or struggle to visualise? The answer picks the feature.
