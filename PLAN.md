# StitchCheck — Knitting/Crochet Pattern Validator: Initial Plan

> **Status:** Disposable. This is v1 thinking, not a contract. Expect to throw most of it away once Emma has used something real.

**Goal:** Take a hand-written knitting pattern in standard notation, parse it, verify the stitch arithmetic is correct, and show a visual preview — so a designer or knitter catches errors before spending 40 hours making something that doesn't fit.

**Architecture:** Three separable layers, deliberately kept apart because they have different correctness standards:

1. **Parser** — text → AST. Formal, testable, no ambiguity allowed.
2. **Verifier** — AST → diagnostics. This is the "Lean" layer: it proves the pattern is internally consistent *as arithmetic*, nothing more.
3. **Renderer** — AST → visual preview. Best-effort, NOT a correctness claim.

**Tech stack (proposed):** TypeScript monorepo. `packages/core` (parser + verifier, zero deps, pure functions), `packages/notation` (stitch dictionary data), `apps/web` (Vite + React + canvas/SVG preview). Vitest for tests.

---

## The core insight, and where the Lean analogy breaks

A knitting row is a **fold over a free monoid**. Each stitch token has an arity:

```
worked:   how many stitches it consumes from the previous row
produced: how many it leaves on the needle
```

| Token | worked | produced |
|---|---|---|
| `k`, `p` | 1 | 1 |
| `k2tog` | 2 | 1 |
| `ssk` | 2 | 1 |
| `yo` | 0 | 1 |
| `kfb` | 1 | 2 |
| `sl1` | 1 | 1 |

A row is valid iff `sum(worked) == current_width`, and the new width is `sum(produced)`. That's it. That is a genuinely checkable invariant, and it's what catches the most common real-world error by far: **the row that eats a different number of stitches than the previous row has.**

**The analogy breaks in two important places, and the plan must respect this:**

1. **`k2tog` and `ssk` both consume 2 and produce 1.** Arithmetic can't tell them apart. One leans right, one leans left. A count-checker passes both; a *visual* checker must not. So correctness and preview are separate layers — you cannot prove "looks right".
2. **Gauge is outside the formal system.** A pattern can be 100% valid arithmetic and still knit up 15cm too small. The tool must never imply otherwise.

So the honest pitch is: **"catches counting and structure errors, not fit or taste errors."** Overclaiming here would be the fastest way to lose Emma's trust.

## Prior art — read this before writing code

Someone has already done substantial work on exactly this and it validates the design:

- **Purl (arXiv 1606.08708)** — "Domain Specific Language for Modular Knitting Pattern Definitions". A real compiler for knitting patterns with an AST, a verification pass, and HTML output. Its row verifier is literally:
  ```js
  var rowState = { initialWidth: State.width, workedSt: 0, stChange: 0 };
  VerifyRowElemChildren(node, rowState);
  if (rowState.workedSt != State.width) {
      AddMsg(MsgType.Verification, node,
             rowState.workedSt + " sts worked over " + State.width + " sts.");
  }
  ```
  **Use its element taxonomy as the spec.** It enumerates: Cast-On, Pick-Up, Row, Row Elements, Basic Stitches, Compound Stitch, Fixed Stitch Repeat, Undetermined Stitch Repeat, Bind-Off, Join, Pattern, Pattern Body, Row Repeats, Pattern Section. That's a battle-tested decomposition.

- **`@knitting-tools/core`** (npm) — "pattern engine for expanding rows, applying shaping, and compiling pattern DSL". Worth a hard look before building our own. If it's good, we build on it; if not, we at least steal its API shape.

- **`knitting_parse`** (Rust, crates.io) — a parser with lowercase stitch names, comma separation, and paren grouping.

- **Craft Yarn Council** publishes the standard chart symbol set free at yarnstandards.com. Use that for the symbol dictionary rather than inventing icons.

**Decision to make early:** build our own vs. wrap `@knitting-tools/core`. Do this as a spike (see Phase 0), not by assumption.

---

## Scope: what's in and what's out

### In (v1)
- **Written notation only** for knitting. `Row 1: k2, k2tog, yo, k3.`
- Basic stitches + common decreases/increases + `yo` + slip + knit/purl through back
- Parentheses and `*...*` repeats with `rep from *` / `to end`
- Declared stitch counts per row, and flagging where they disagree with arithmetic
- Running stitch-count column (the thing knitters hand-compute in the margin)
- Visual preview: a stitch-grid rendering, flat (not photorealistic)

### Explicitly out (v1)
- Crochet — different algebra entirely, and UK vs US terms are a trap. Separate product.
- Colourwork / intarsia / Fair Isle — needs a 2D chart model, not a 1D row model
- Lace charts — symbol-driven, needs the chart parser first
- Gauge, sizing, fit, yarn substitution
- Anything that claims to tell you the garment will fit

### The crochet question (UNRESOLVED — ask Emma)
Crochet is not just "different stitches". `dc` means *double crochet* in UK terms but *single crochet* in US terms. Same token, different operation. Any crochet support needs an explicit UK/US dialect flag before parsing a single character. **Do not build crochet into v1.** If Emma's interest is mostly crochet, that changes the whole product and we should find out in Phase 0.

---

## Phase 0 — Spikes (do these BEFORE committing to the plan)

The plan below is fiction until these are answered. Each is a throwaway in `spikes/`.

### Spike 1: Whose patterns, and in which dialect? (BLOCKING)
Ask Emma for 3 real patterns she has knitted or wants to knit. Then answer:
- Written or chart? (If mostly chart, the parser is the wrong first feature.)
- Knitting or crochet? (If mostly crochet, stop and re-plan.)
- What stitch vocabulary actually appears? Build the dictionary from her patterns, not from a textbook.
- Does she trust the row counts in the patterns she uses, or does she recount? (If she recounts, the pain is real.)

**Verdict format:** VALIDATED / PARTIAL / INVALIDATED, plus the actual stitch list extracted.

### Spike 2: Does `@knitting-tools/core` do enough?
Install it, feed it a real pattern, see if it parses and whether it verifies counts. Compare against writing our own parser for one row type.
**Decides:** build vs. wrap. Output a head-to-head table.

### Spike 3: Can we render a legible stitch grid?
Render a 20×20 stockinette-with-shaping swatch as SVG. Show Emma.
**Kills the idea if:** it's unreadable, or it's not obviously more useful than the written pattern next to it.

---

## Verification model (the heart of it)

```ts
type StitchOp = {
  token: string;          // 'k2tog'
  worked: number;         // stitches consumed from prev row
  produced: number;       // stitches left on needle
  lean?: 'left' | 'right' | 'none';  // for rendering only
};

type RowState = {
  initialWidth: number;
  worked: number;
  stChange: number;
};

// per row:
//   sum(worked) must === currentWidth        -> else error
//   newWidth = currentWidth + stChange
//   currentWidth = newWidth
```

### Diagnostics we can actually produce (each with a precise source location)

| Code | Meaning | Example |
|---|---|---|
| `SC001` | Row works more stitches than exist | "Row 5 works 24 sts over 22 sts" |
| `SC002` | Row works fewer stitches than exist | "Row 7 works 20 sts over 22 sts" |
| `SC003` | Unknown stitch token | "Unknown stitch 'k3tog' at col 12" |
| `SC004` | Unbalanced parentheses | "Unclosed '(' opened at col 8" |
| `SC005` | Repeat count doesn't divide | "*k2tog, yo* rep 5 times over 22 sts" |
| `SC006` | Declared row count ≠ computed | "Row 5 declares 22 sts, arithmetic gives 24" |
| `SC007` | Decrease would go negative | "k2tog at col 1 requires 2 sts, row has 0 left" |

`SC006` is the money diagnostic — it's the one that catches a pattern in a book where the designer mistyped.

---

## Task breakdown

Each task should be 2–5 minutes of focused work. TDD throughout: failing test → run it → minimal code → run it → commit.

### Phase 1 — Skeleton

**Task 1: Monorepo scaffold**
- Create: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`
- Verify: `pnpm -r exec tsc --noEmit` exits 0

**Task 2: Core package scaffold + test harness**
- Create: `packages/core/package.json`, `packages/core/src/index.ts`, `vitest.config.ts`
- Test: `packages/core/src/__tests__/smoke.test.ts` — `expect(true).toBe(true)`
- Verify: `pnpm test` passes 1 test

### Phase 2 — Stitch dictionary

**Task 3: Define the StitchOp type and a starter dictionary**
- Create: `packages/core/src/notation/stitches.ts`
- Content: the table from "The core insight" above, ~15 stitches
- Test: every entry has integer `worked`/`produced` ≥ 0

**Task 4: Stitch lookup with helpful failure**
- Create: `packages/core/src/notation/lookup.ts`
- Test: `lookup('k')` → `{worked:1, produced:1}`; `lookup('zzz')` → null
- Note: case-insensitivity (`K2Tog` === `k2tog`) matters — real patterns are inconsistent

### Phase 3 — Parser (written notation)

**Task 5: Tokeniser for a single row**
- Create: `packages/core/src/parser/tokenise.ts`
- Test: `"k2, k2tog, yo"` → `['k2','k2tog','yo']`
- Handles: commas, whitespace, trailing period

**Task 6: Parse a stitch token into its op**
- Test: `k2` → `{token:'k', repeat:2}` (count prefix)
- Test: `k2tog` → single op, NOT `k2` + `tog`

**Task 7: Parse parentheses as a group**
- Test: `"(k1, p1)"` → Group node with children
- Test: unclosed `(k1, p1` → SC004

**Task 8: Parse `*...*` repeats**
- Test: `"*k2tog, yo* rep 3 times"` → Repeat node, count 3
- Test: `"*k1* to end"` → Repeat node, count null (undetermined)
- See Purl's "Undetermined Stitch Repeat" handling for the resolution strategy

**Task 9: Parse a full row with declared count**
- Test: `"Row 5: k2, k2tog, k3. (6 sts)"` → Row node, index 5, declared 6

### Phase 4 — Verifier

**Task 10: Fold a flat row**
- Test: `k2, k2tog, k3` over width 6 → worked 6, change 0
- This is the minimum viable verifier

**Task 11: Emit SC001 / SC002**
- Test: row working 24 over 22 → diagnostic with exact numbers

**Task 12: Verify across rows, threading width**
- Test: 4-row sequence where row 3 breaks the chain → error only on row 3

**Task 13: Resolve undetermined repeats against available width**
- Test: `*k2tog, yo* to end` over 22 sts → 11 repeats
- This is genuinely tricky; expect to iterate

**Task 14: SC006 — declared vs computed mismatch**
- Test: declares 22, arithmetic says 24 → SC006, and report BOTH numbers

### Phase 5 — Preview

**Task 15: AST → stitch grid**
- Create: `packages/core/src/render/grid.ts`
- Test: the grid's row lengths match computed widths

**Task 16: SVG renderer with real symbols**
- Create: `packages/core/src/render/svg.ts`
- Symbols sourced from Craft Yarn Council standard set
- **Palette/craft paper aesthetic:** warm off-white background, muted yarn-tone palette, thin ink strokes, soft shadow — a notebook page, not a dashboard

**Task 17: Lean into `lean`** — emphasise the direction differentiator visually
- `k2tog` draws a right-leaning glyph, `ssk` a left-leaning one
- Test: both produce identical counts but different rendered symbols

### Phase 6 — Web app

**Task 18: Two-pane UI** — pattern textarea left, preview + diagnostics right
**Task 19: Live re-verify on keystroke (debounced)**
**Task 20: Click a diagnostic → highlight the offending span in the textarea**

---

## Files likely to change

```
stitchcheck/
├── package.json
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── packages/
│   └── core/
│       ├── package.json
│       ├── vitest.config.ts
│       └── src/
│           ├── index.ts
│           ├── notation/
│           │   ├── stitches.ts      # the arity dictionary
│           │   └── lookup.ts
│           ├── parser/
│           │   ├── tokenise.ts
│           │   └── parse.ts
│           ├── verify/
│           │   ├── row.ts
│           │   └── diagnostics.ts
│           ├── render/
│           │   ├── grid.ts
│           │   └── svg.ts
│           └── __tests__/
├── apps/web/
│   └── src/App.tsx
└── spikes/
    ├── 001-patterns/
    ├── 002-library/
    └── 003-render/
```

## Tests / validation

- **Unit:** every stitch in the dictionary has a round-trip test; every diagnostic code has at least one test that produces it and one near-miss that doesn't.
- **Golden files:** the 3 real patterns Emma supplies in Spike 1 become fixtures. Their expected diagnostics are the acceptance criteria.
- **UAT with Emma:** she feeds it a pattern she knows has an error and one she knows is correct. If it flags the good one, it's broken — false positives destroy trust faster than misses.
- **The false-positive rule:** ship with a "why did you flag this?" explanation on every diagnostic. An unexplained red squiggle in a crafting tool is worse than no tool.

## Risks and tradeoffs

| Risk | Severity | Mitigation |
|---|---|---|
| Emma's patterns are charts, not written | **High** — invalidates v1 | Spike 1, blocking |
| Emma mainly crochets | **High** — different product | Spike 1, blocking |
| `@knitting-tools/core` already does this | Med — wasted effort or great shortcut | Spike 2 |
| Undetermined repeats (`to end`) are harder than they look | Med | Isolate in Task 13, accept limitation if needed |
| Shaping across rows needs a 2D model, not a fold | **High** for garments | v1 scopes to flat pieces; be explicit in UI |
| Overclaiming ("checks your pattern") destroys trust | High | UI copy: "checks the counting, not the fit" |

## Open questions

1. **Knitting or crochet?** (blocking — ask Emma)
2. Written or chart notation predominantly? (blocking)
3. Is this for Emma's own use, a design tool for selling patterns, or a teaching aid? Different answer changes the UI completely.
4. Do we want to support multiple stitch traditions (Continental vs English naming)? Probably not v1.
5. Does she want it mobile? Knitting in front of a pattern happens on a sofa, on a phone. That's a real constraint.

## Definition of done for v1

Emma pastes in a real pattern she has made, the tool says "all rows check out" or points at the exact row with a wrong count, and shows a preview she recognises as the thing she knitted. Nothing else.
