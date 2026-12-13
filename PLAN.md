# StitchCheck — Crochet Pattern Validator: Plan v2

> **Status:** Disposable. v2 supersedes v1 after Spike 002. v1 assumed knitting; we're going crochet-first instead. Most of v1's architecture survives; the *reasoning about what crochet actually is* does not.

**Goal:** Take a hand-written crochet pattern in standard notation, parse it, verify the stitch arithmetic, and show a visual preview of the fabric it produces — so mistakes are caught before 40 rounds of work.

**Why crochet first:** Emma crochets. That's the whole reason. UAT with a real maker beats a theoretically tidier problem.

---

## What Spike 002 changed (read this first)

### 1. The validator is commodity — the preview is not

These already exist and are free:

| Tool | Does | Gap |
|---|---|---|
| CropchetMetrics | Stitch-count auditor, US/UK toggle, amigurumi shape gen | No fabric preview |
| Craftuary | Chrome extension, counts every round | US only, no preview |
| YarnUP | iOS, audits counts + repeats | No preview |

**Decision:** don't lead with count validation. Match it as table stakes, then win on **visual preview** — the thing nobody does well.

### 2. `@knitting-tools/core` is INVALIDATED

Measured, not assumed. It *reshapes rows to fit the width* rather than reporting that they don't fit:

- `k7` over 6 stitches → silently becomes 6 stitches
- `k2 yo k2` over 4 → **silently drops a stitch from the user's pattern**

For a validator, silently editing the user's pattern is the worst possible behaviour. Write our own parser. Details in `spikes/002-library-and-crochet/FINDINGS.md`.

### 3. Turning chains are the real hard problem

Craft Yarn Council: *"never count the turning ch-1 as a stitch"* for sc — but for taller stitches it usually *does* count, and patterns don't always say.

```
Row 2: ch 1, turn, sc across (30)     ← ch 1 does NOT count
Row 2: ch 3 (counts as first dc), dc across (13)   ← ch 3 DOES count
```

Same token shape, different semantics. A correct verifier needs a **per-pattern turning-chain convention**, and should flag patterns that are inconsistent about it. This is where real patterns break, and where the existing tools look weak.

### 4. US/UK is a correctness switch, not a display preference

`dc` is *double crochet* in UK, *single crochet* in US. Same token, different stitch, different height, different yarn use. Getting it wrong silently produces wrong counts for half of users.

**Non-negotiable:** dialect is set before parsing, shown prominently, and overridable.

```ts
type Dialect = 'UK' | 'US';
```

---

## The crochet algebra (differs from knitting — don't port Purl)

Purl's `rowState` fold is knitting-only. Crochet has different structure:

```ts
type StitchOp = {
  token: string;        // 'dc', 'sc2tog', 'ch'
  consumes: number;     // stitches worked into (0 for ch at row start)
  produces: number;     // stitches created
  height: 0 | 1 | 2 | 3; // chain=0, sc=1, hdc/dc=2, tr=3 — drives turning chain logic
};

type RoundState = {
  declaredCount: number | null;   // from "(30)" at end of line
  computedCount: number;
  turningChain: 'counts' | 'does-not-count' | 'unspecified';
  isRound: boolean;               // rnds join, rows turn
};
```

A **row/round is valid** when the stitches worked + turning chain treatment reconcile with the previous count *and* the declared count, if printed.

Key differences from knitting:
- **Rounds** join into a ring (or spiral); rows turn
- **Turning chains** may consume nothing but produce a stitch
- **`in same st`** increases inside an existing stitch
- **Foundation chains** are a separate object (`sc in 2nd ch from hook`)
- **`skip N sts`** consumes without producing
- **Amigurumi** spirals have no join and count continuously

---

## Diagnostics

| Code | Meaning | Example |
|---|---|---|
| `CR001` | Row works more stitches than available | "Rnd 5 works 25 sts, previous round has 24" |
| `CR002` | Row works fewer stitches than available | "Rnd 7 works 22 sts, previous round has 24" |
| `CR003` | Unknown abbreviation for this dialect | "'htr' is not a US term — did you mean 'hdc'?" |
| `CR004` | Unbalanced parentheses/brackets | "Unclosed '(' at col 8" |
| `CR005` | Repeat count doesn't fit | "(sc, inc) x 6 over 25 sts" |
| `CR006` | **Declared count ≠ computed count** | "Line says (24), arithmetic gives 26" |
| `CR007` | Turning chain inconsistency | "ch-3 counted here, not counted on Rnd 4" |
| `CR008` | Dialect mismatch suspected | "Pattern uses both UK 'htr' and US 'hdc'" |

`CR006` and `CR007` are the money diagnostics. `CR007` is the one nobody else appears to do.

---

## Phase 0 — Spikes (BLOCKING before any real code)

### Spike 1: Emma's actual patterns
Get 3 real patterns she's worked. Determine:
- UK or US terms? (Check for `sc` — that's a US tell — and `htr` — that's a UK tell)
- Rows, rounds, or amigurumi?
- Does she already use CrochetMetrics/Craftuary? If so, **what's missing?**
- What actually goes wrong: lost count, bad published pattern, can't visualise?

### Spike 2: Turning-chain convention — can we infer it reliably?
Take 10 real patterns, hand-label each row's turning-chain treatment, then try to infer it from the text alone. If inference is unreliable, we need an explicit per-pattern setting and that's a UX decision.

### Spike 3: Can we render crochet preview legibly?
Crochet fabric texture is very different from knitting. Stitch symbols for crochet are standardised but the *fabric* rendering is harder — it's more three-dimensional. Render a 20-stitch × 10-row swatch of (sc, inc) shaping. Show Emma.

**Kills the idea if** it's not obviously more useful than the pattern text alone.

---

## Crochet stitch dictionary (starter, UK/US dual)

Height column drives turning-chain logic.

| Token (UK) | Token (US) | Consumes | Produces | Height | Name (UK / US) |
|---|---|---|---|---|---|
| `ch` | `ch` | 0 | 1 | 0 | chain |
| `ss` | `sl st` | 1 | 0 | 0 | slip stitch |
| `dc` | `sc` | 1 | 1 | 1 | double / single crochet |
| `htr` | `hdc` | 1 | 1 | 2 | half treble / half double |
| `tr` | `dc` | 1 | 1 | 2 | treble / double crochet |
| `dtr` | `tr` | 1 | 1 | 3 | double treble / treble |
| `dc2tog` | `sc2tog` | 2 | 1 | 1 | decrease |
| `tr2tog` | `dc2tog` | 2 | 1 | 2 | decrease |
| `inc` | `inc` | 1 | 2 | 1 | 2 in same st |
| `dec` | `dec` | 2 | 1 | 1 | decrease |
| `skip` | `skip` | 1 | 0 | — | skip |
| `tog` | `tog` | — | — | — | suffix |

Note `dc2tog` in UK is *not* the same operation as `dc2tog` in US. Mapping must be by (dialect, token) → op, never token alone.

---

## Task breakdown

TDD throughout: failing test → run → minimal code → run → commit. Each 2–5 minutes.

### Phase 1 — Skeleton

**Task 1:** Monorepo scaffold — `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`. Verify `pnpm -r exec tsc --noEmit` exits 0.

**Task 2:** `packages/core` scaffold + vitest. Test: smoke test passes.

### Phase 2 — Dialect + dictionary

**Task 3:** Define `Dialect` type and `StitchOp`. Test: a US `dc` op has `height: 2`; a UK `dc` op has `height: 1`.

**Task 4:** Dual dictionary keyed by `(dialect, token)`. Test: `lookup('US','dc')` ≠ `lookup('UK','dc')`, and both resolve.

**Task 5:** `CR003` on unknown token, with dialect-aware "did you mean". Test: `lookup('US','htr')` → error suggesting `hdc`.

### Phase 3 — Parser

**Task 6:** Tokenise a row — commas, whitespace, trailing `(N)` count capture.
**Task 7:** Parse stitch repeats: `3 sc` → count prefix.
**Task 8:** Parse grouped repeats: `(sc, inc) x 6`, `*sc 2, inc* rep`, `[...]`.
**Task 9:** Parse line prefixes: `Rnd 1:`, `Row 3:`, `Rnds 7-12:`.
**Task 10:** Capture declared count from trailing `(24)`. Test: `Rnd 3: (sc, inc) x 6 (18)` → declared 18.

### Phase 4 — Verifier

**Task 11:** Fold a flat row, ignoring turning chains. Test: `(sc, inc) x 6` over 6 → works 18.

**Task 12:** Thread count across rows. Test: 4-line amigurumi sequence, error only where it breaks.

**Task 13:** `CR006` — compare computed vs declared. Test: declares (24), computes 26 → error naming both.

**Task 14:** Turning chain handling — `ch 1, turn` consumes 0, produces 0 by default. Test: `Row 2: ch 1, turn, sc across (30)`.

**Task 15:** Turning chain that counts — `ch 3 (counts as first dc)`. Test: `ch 3, dc 12` over 13 → valid.

**Task 16:** `CR007` — detect inconsistency across rows.

**Task 17:** Handle `skip`. Test: `sc 2, skip 1, sc 2` consumes 5.

### Phase 5 — Preview

**Task 18:** AST → stitch grid (row lengths match computed).
**Task 19:** SVG renderer with CYC crochet symbols.
**Task 20:** Fabric texture — not a flat symbol grid; crochet stitches interlock. This is the differentiator; spend time here.
**Task 21:** Palette: warm craft-paper aesthetic, yarn tones, soft shadows. A notebook page, not a dashboard.

### Phase 6 — Web app

**Task 22:** Two-pane: pattern textarea left, preview + diagnostics right.
**Task 23:** Dialect toggle, prominent, defaults to UK (Leeds).
**Task 24:** Live re-verify on keypress, debounced.
**Task 25:** Click diagnostic → highlight source span.

---

## Files likely to change

```
stitchcheck/
├── packages/core/src/
│   ├── dialect.ts              # Dialect type, detection hints
│   ├── notation/
│   │   ├── stitches.ts         # dual UK/US dictionary
│   │   └── lookup.ts           # (dialect, token) -> StitchOp
│   ├── parser/
│   │   ├── tokenise.ts
│   │   └── parse.ts            # lines, groups, repeats, declared counts
│   ├── verify/
│   │   ├── round.ts            # RowState fold + turning chains
│   │   └── diagnostics.ts      # CR001-CR008
│   ├── render/
│   │   ├── grid.ts
│   │   └── svg.ts
│   └── __tests__/
├── apps/web/src/App.tsx
└── spikes/
    ├── 001-patterns/
    ├── 002-library-and-crochet/FINDINGS.md   ← done
    └── 003-render/
```

## Tests / validation

- **Unit:** every dictionary entry round-trips; every diagnostic has a trigger test and a near-miss test that must NOT trigger.
- **Golden files:** Emma's 3 patterns become fixtures.
- **UAT:** she feeds a known-good and a known-bad pattern. **A false positive on the good one is a release blocker** — in a crafting tool, a wrong red squiggle is worse than no tool.
- **CR007 is heuristic.** If we can't hit >90% precision on turning chains, ship it as a warning, not an error.

## Risks

| Risk | Severity | Mitigation |
|---|---|---|
| Free competitors already do this | **High** | Preview is the differentiator; don't compete on count-checking alone |
| Emma doesn't want another tool | **High** | Spike 1 — ask what's actually missing |
| Turning chains un-inferable | **High** | Explicit per-pattern setting; CR007 as warning |
| Crochet fabric render looks wrong | **High** | Spike 3; show Emma before building further |
| Dialect detected wrong, silently | **High** | Always display, always overridable, flag mixed-dialect |
| Building a commodity validator | Med | Match, don't lead |

## Open questions

1. UK or US? (blocking)
2. Rows, rounds, or amigurumi? (blocking — three different verifiers)
3. What's missing from CrochetMetrics for her? (blocking — don't rebuild solved things)
4. Phone or desktop? (crocheting on a sofa is a phone use case)
5. Is the preview for *planning* or for *checking after a row*? Different UI entirely.

## Definition of done for v1

Emma pastes a real pattern she's worked, sees either "all rounds check out" or the exact round that's wrong, and a preview she recognises as the thing she made.
