# StitchCheck — Crochet Pattern Validator: Plan v3

> **Status:** Disposable. v3 supersedes v2. Phase 0 blockers are now answered.

**Goal:** Take a hand-written crochet pattern in UK written notation, worked in rows, parse it, verify the stitch arithmetic, and preview the fabric it produces.

**SME / UAT:** Emma. Leeds. UK terms. Works rows. Does not use an existing checker.

---

## Phase 0 — RESOLVED

| Question | Answer | Consequence |
|---|---|---|
| Knitting or crochet? | **Crochet** | Purl/knitting research is background only |
| UK or US terms? | **UK** | One dictionary. No dialect toggle in v1. |
| Rows, rounds, amigurumi? | **Rows** | No round-joining logic, no spiral counting |
| Written or chart? | Written (implied by "rows" + no tool) | Chart parser not needed for v1 |
| Existing tool? | **No** | No incumbent to displace — but also no validated pain |

### What this eliminates

- **US dialect entirely.** `dc` is unambiguously double crochet. No `dc`/`sc` collision to resolve. This removes the single largest source of silent wrongness.
- **Rounds and amigurumi.** No joining, no spiral markers, no continuous counting. Rows turn.
- **Dialect detection heuristics.** `CR008` (mixed dialect) is cut from v1.

### What this *doesn't* eliminate

**Turning chains remain the hard problem**, and rows make them *more* prominent, not less — every row has one. UK row crochet:
- `ch 1, turn` before `dc` rows — the ch-1 typically does **not** count
- `ch 2, turn` before `htr` — usually does not count
- `ch 3, turn` before `tr` — **usually counts as the first tr**

And patterns state this inconsistently. This is still Spike 2 and still the main correctness risk.

### The honest caveat

"No" to an existing tool means two things at once:
1. No incumbent to beat — good.
2. **No evidence she has this problem.** She may simply not hit pattern errors, or not care.

That second one is a real risk to the whole project. The cheapest way to test it: put a known-bad pattern in front of her and see whether the tool's output is *useful* or merely *correct*.

---

## Spike 1 (revised): Emma's actual patterns — still needed

The blockers are answered, but we still need **the fixtures**. Without 3 real patterns there is nothing to test against.

Ask Emma for 3 patterns she has actually worked in rows, UK terms. For each, note:
- What stitches appear (build the dictionary from hers, not from a textbook)
- Does the pattern print stitch counts per row? (`(24)` at end of line)
- Does it say "ch 1, turn" / "ch 3, turn" explicitly, or assume it?
- Did she hit any errors in it? Did she recount?

**This is the highest-value task remaining before code.**

## Spike 2 (still blocking): turning chains

Hand-label the turning-chain treatment on 10 real UK row patterns, then test whether it can be inferred from text alone.

Expected outcome: **partially inferable**. `ch 3` before `tr` counts; `ch 1` before `dc` doesn't. But when a pattern is ambiguous, we need an explicit per-pattern setting — and that's a UX decision, not a parsing one.

**Fallback if inference is unreliable:** default by stitch height (`ch1`→doesn't count, `ch3`→counts), never report a turning-chain error as fatal, only as a warning (`CR007`).

## Spike 3: render legibility

Crochet fabric is more three-dimensional than knitting. Render a 20-stitch × 10-row swatch with shaping. Show Emma.

---

## The model (UK rows)

```ts
type UkStitchOp = {
  token: string;    // 'dc', 'tr', 'dc2tog'
  consumes: number; // stitches worked into
  produces: number; // stitches created
  height: 0|1|2|3;  // ch=0, dc=1, htr=2, tr=3
};

type RowState = {
  declaredCount: number | null;  // from trailing "(24)"
  computedCount: number;
  turningChain: 'counts' | 'does-not-count' | 'unspecified';
};
```

A row is valid when stitches worked reconcile with the previous row's count **and** with the declared count if printed.

### UK row stitch dictionary (v1)

| Token | Consumes | Produces | Height | Name |
|---|---|---|---|---|
| `ch` | 0 | 1 | 0 | chain |
| `ss` | 1 | 0 | 0 | slip stitch |
| `dc` | 1 | 1 | 1 | double crochet |
| `htr` | 1 | 1 | 2 | half treble |
| `tr` | 1 | 1 | 2 | treble |
| `dtr` | 1 | 1 | 3 | double treble |
| `dc2tog` | 2 | 1 | 1 | dc 2 together |
| `tr2tog` | 2 | 1 | 2 | tr 2 together |
| `dc3tog` | 3 | 1 | 1 | dc 3 together |
| `inc` | 1 | 2 | 1 | 2 dc in same st |
| `dec` | 2 | 1 | 1 | decrease |
| `skip` | 1 | 0 | — | skip |

`ch` inside a row (not as turning chain) consumes 0, produces 1 — that's how shaping like `ch 2, skip 2` (buttonholes) works.

---

## Diagnostics (v1, UK rows only)

| Code | Meaning | Example |
|---|---|---|
| `CR001` | Row works more stitches than available | "Row 5 works 25 sts, Row 4 has 24" |
| `CR002` | Row works fewer stitches than available | "Row 7 works 22 sts, Row 6 has 24" |
| `CR003` | Unknown abbreviation | "'sc' is not a UK term — did you mean 'dc'?" |
| `CR004` | Unbalanced parentheses/brackets | "Unclosed '(' opened at col 8" |
| `CR005` | Repeat count doesn't fit | "(dc, inc) x 6 over 25 sts" |
| `CR006` | **Declared ≠ computed** | "Line says (24), arithmetic gives 26" |
| `CR007` | Turning chain inconsistency | "ch-3 counted here, not counted on Row 4" — **warning only** |

`CR003` earning its keep: a UK crocheter pasting a US pattern gets a *useful* error ("'sc' is not a UK term") rather than silent nonsense. Cheap, high value.

`CR006` and `CR007` are the differentiators. `CR007` ships as a warning, never fatal.

---

## Tasks

TDD throughout: failing test → run → minimal code → run → commit. 2–5 min each.

### Phase 1 — Skeleton
**T1** Monorepo scaffold. Verify `pnpm -r exec tsc --noEmit` exits 0.
**T2** `packages/core` + vitest. Smoke test passes.

### Phase 2 — Dictionary
**T3** `UkStitchOp` type + the v1 dictionary above. Test: every entry has integer consumes/produces; heights match the table.
**T4** `lookupUK(token)` with case-insensitivity (`DC` === `dc`). Test: `dc2tog` resolves as one op, not `dc`+`2tog`.
**T5** `CR003` with UK-aware suggestion. Test: `sc` → error suggesting `dc`.

### Phase 3 — Parser
**T6** Tokenise a row: commas, whitespace, trailing `(N)` capture.
**T7** Count prefixes: `3 dc` → count 3.
**T8** Groups: `(dc, inc) x 6`, `*dc 2, inc* rep`, `[...]`.
**T9** Line prefixes: `Row 3:`, `Rows 7-12:`.
**T10** Declared count capture. Test: `Row 3: (dc, inc) x 6 (18)` → declared 18.

### Phase 4 — Verifier
**T11** Fold a flat row, no turning chain. Test: `(dc, inc) x 6` over 6 → works 18.
**T12** Thread counts across rows. Test: 6-row sequence, error only where it breaks.
**T13** `CR006` declared vs computed, reporting both numbers.
**T14** `ch 1, turn` — consumes 0, produces 0. Test: `Row 2: ch 1, turn, dc across (30)` over 30 → valid.
**T15** `ch 3 (counts as first tr)` — produces 1. Test: `ch 3, tr 12` over 13 → valid.
**T16** `CR007` inconsistency detection — warning severity.
**T17** `skip`. Test: `dc 2, skip 1, dc 2` consumes 5.

### Phase 5 — Preview
**T18** AST → stitch grid; row lengths match computed.
**T19** SVG renderer, CYC UK symbols.
**T20** Fabric texture — crochet stitches interlock; not a flat symbol grid. The differentiator.
**T21** Craft-paper aesthetic: warm off-white, yarn tones, thin ink, soft shadow.

### Phase 6 — Web app
**T22** Two-pane: textarea left, preview + diagnostics right.
**T23** No dialect toggle (UK only). Show "UK terms" as a static label.
**T24** Live re-verify, debounced.
**T25** Click diagnostic → highlight source span.

---

## Files

```
packages/core/src/
├── notation/stitches.ts      # UK dictionary
├── notation/lookup.ts        # lookupUK + CR003 suggestions
├── parser/tokenise.ts
├── parser/parse.ts           # lines, groups, repeats, declared counts
├── verify/row.ts             # RowState fold + turning chains
├── verify/diagnostics.ts     # CR001-CR007
├── render/grid.ts
├── render/svg.ts
└── __tests__/
apps/web/src/App.tsx
spikes/001-patterns/          # Emma's 3 patterns as fixtures
spikes/003-render/
```

## Validation

- **Unit:** every dictionary entry round-trips. Every diagnostic has a trigger test *and* a near-miss test that must not trigger.
- **Golden files:** Emma's 3 patterns are the fixtures; their expected diagnostics are acceptance criteria.
- **False positives are release blockers.** In a crafting tool a wrong red squiggle destroys trust faster than a missed error.
- **Usefulness test (new, from "no existing tool"):** show Emma a known-bad pattern and ask whether the output helped. Correct-but-unhelpful is a failed v1.

## Risks

| Risk | Severity | Mitigation |
|---|---|---|
| **No validated pain** — she may not have this problem | **High** | Usefulness test above, before building Phase 5 |
| Turning chains un-inferable | **High** | Spike 2; `CR007` warning-only; explicit setting if needed |
| Crochet fabric render looks wrong | **High** | Spike 3 before investing in T20 |
| Building for a user of one | Med | Fine for v1 — UAT is the point |
| Preview is a nice-to-have, not a need | Med | Test with Emma before polishing |

## Open questions

1. Phone or desktop? (crocheting on a sofa is a phone use case — affects Phase 6 entirely)
2. Is the preview for planning before starting, or checking after each row? Different UI.
3. Does she want it to *store* patterns, or just check-and-discard?

## Definition of done for v1

Emma pastes a real UK row pattern she's worked, sees either "all rows check out" or the exact row that's wrong, and a preview she recognises as the thing she made.
