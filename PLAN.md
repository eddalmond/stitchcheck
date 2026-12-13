# StitchCheck — Crochet Pattern Validator: Plan v4

> **Status:** Disposable. v4 supersedes v3. Product framing is now settled.

**Goal:** Emma pastes in a crochet pattern she found online (Pinterest, a blog, a free PDF) and finds out whether it actually adds up — before she spends an evening on it.

**SME / UAT:** Emma. UK terms. Rows. No existing checker.
**Delivery:** Web page. Paste text in, get a verdict and a preview.

---

## The product in one sentence

*"Is this pattern I found on Pinterest actually coherent?"*

That's narrower than "a validator" and much more useful, because it names the moment: the pattern is in front of her, she doesn't know the source, and she wants to know whether to trust it before starting.

## The two-mode problem (this is the core design decision)

**Declared stitch counts are optional.** Many free patterns don't print `(24)` at the end of each row. So:

| Mode | Input has printed counts? | What we can check | The promise |
|---|---|---|---|
| **Mode A: anchored** | Yes | Declared vs computed, per row | "Row 7 says 24 but works 26" — catches designer errors |
| **Mode B: unanchored** | No | Internal consistency only | "By row 9 you'd have 14 stitches, not the 18 the shape needs" — catches structural drift |

**Both modes are valuable, but they are not the same promise, and the UI must never blur them.** Claiming "this pattern has errors" when we only did a consistency check would be dishonest — a pattern can be internally consistent and still wrong.

### Mode B is the harder and more interesting one

Without anchors, errors compound silently. Row 3 gains a stitch, rows 4-20 carry it, and the fabric is quietly wrong — but each individual row "works". So Mode B needs something more than per-row checking:

- **Drift detection** — track the count trajectory. If a "straight" section drifts by +1 every 3 rows, that's a red flag even though no single row is invalid.
- **Shape sanity** — a sleeve that gains 2 stitches per row for 30 rows is arithmetically fine and physically absurd. Flag implausible trajectories (generously — this is a warning, never an error).
- **Explicit unknown** — when a row can't be resolved (an undetermined repeat with no width to divide into), say "can't verify" rather than guessing. **Silence over confidence.**

This is where **honesty matters more than coverage**. Emma will trust this tool only if it distinguishes "this is definitely wrong" from "I couldn't check this bit".

---

## What we're NOT building (and why)

Cut deliberately, from evidence, not laziness:

| Cut | Why |
|---|---|
| OCR / screenshot input | Emma can copy-paste. Don't build a vision pipeline for an assumption. |
| URL fetching | Same — she pastes text. Also avoids scraping blogs and bypassing paywalls. |
| Ad-text stripping | Falls out of paste-only. She selects the pattern, she gets the pattern. |
| US dialect | She works UK. `CR003` catches US patterns with a useful message instead. |
| Rounds / amigurumi | She works rows. Different verifier entirely. |
| Charts | Written notation only. |
| Storing patterns | Check-and-discard. No library, no accounts, no database. |

**No accounts, no database, no server-side storage.** A web page that runs entirely in the browser. That's a privacy win (her patterns never leave her machine) and it removes an entire category of work.

---

## The model (UK rows, optionally anchored)

```ts
type UkStitchOp = {
  token: string;
  consumes: number;  // stitches worked into
  produces: number;  // stitches created
  height: 0|1|2|3;   // ch=0, dc=1, htr=2, tr=3
};

type RowResult = {
  line: number;
  computedCount: number;
  declaredCount: number | null;   // null in Mode B
  verdict: 'ok' | 'mismatch' | 'unverifiable';
  turningChain: 'counts' | 'does-not-count' | 'unspecified';
};

type PatternVerdict = {
  mode: 'anchored' | 'unanchored' | 'mixed';
  rows: RowResult[];
  drift: DriftFinding[];     // Mode B's main output
  confidence: 'high' | 'partial';
};
```

`mode: 'mixed'` matters — real patterns often print counts on some rows and not others. Don't force a binary.

---

## Diagnostics

### Errors (something is definitely wrong)

| Code | Meaning | Example |
|---|---|---|
| `CR001` | Row works more stitches than available | "Row 5 works 25 sts; Row 4 left 24" |
| `CR002` | Row works fewer stitches than available | "Row 7 works 22 sts; Row 6 left 24" |
| `CR003` | Unknown abbreviation, UK-aware | "'sc' isn't a UK term — did you mean 'dc'?" |
| `CR004` | Unbalanced parentheses/brackets | "Unclosed '(' at col 8" |
| `CR005` | Repeat count doesn't divide the width | "(dc, inc) x 6 needs 18; row has 20" |
| `CR006` | Declared ≠ computed (Mode A only) | "Line says (24); arithmetic gives 26" |

### Warnings (might be wrong, don't know)

| Code | Meaning | Example |
|---|---|---|
| `CR007` | Turning chain inconsistency | "ch-3 counted here, not counted on Row 4" |
| `CR008` | Drift in a straight section | "Rows 6–11 each gain a stitch — is that intended?" |
| `CR009` | Implausible shape trajectory | "Gaining 2 sts/row for 30 rows makes a very odd sleeve" |
| `CR010` | Unverifiable row | "Row 9 has a repeat that doesn't resolve against 24 sts — skipped" |

**`CR010` is the honesty valve.** Every tool like this eventually guesses; ours says "I couldn't check that". Showing it prominently is what makes the rest trustworthy.

### Never fatal
Nothing that isn't `CR001`–`CR006` should ever be presented as "this pattern is broken". The headline is either "counts check out", "there's a problem on row N", or **"I could only check consistency, and here's what I found"**.

---

## Spike 1 — Emma's real Pinterest patterns (STILL BLOCKING)

Now *more* important, because the product assumption is about patterns she found online.

Ask for 3 patterns she's actually found and worked. For each:
- **Does it print counts per row?** (determines Mode A vs B — this is the question that matters)
- What stitches appear? (dictionary comes from hers)
- Does it say `ch 1, turn` explicitly, or assume?
- Does it use "Row 1" / "Rnd 1" / "Round 1" / no prefix at all?
- How is it laid out when pasted? (line per row? wrapped? numbered?)

**If all 3 are Mode B (no counts), reconsider the product framing entirely** — Mode B is a weaker promise and we should know that before building the UI around Mode A.

## Spike 2 — turning chains, UK rows

Hand-label 10 real UK row patterns. Test inference from text alone.

Expected: partially inferable. `ch 1` before `dc` → doesn't count. `ch 3` before `tr` → counts. Ambiguous cases become `CR007` warnings, never errors.

## Spike 3 — render legibility

20-stitch × 10-row swatch with shaping. Show Emma. Kill it early if it's not obviously better than the written text.

---

## Tasks

TDD throughout. 2–5 min each.

### Phase 1 — Skeleton
**T1** Monorepo scaffold (`packages/core`, `apps/web`). `tsc --noEmit` clean.
**T2** Core package + vitest, smoke test.

### Phase 2 — Dictionary
**T3** `UkStitchOp` + v1 dictionary (table below). Every entry integer-typed.
**T4** `lookupUK(token)`, case-insensitive. `dc2tog` is one op, not `dc`+`2tog`.
**T5** `CR003` with UK-aware suggestion (`sc` → `dc`).

### Phase 3 — Parser
**T6** Tokenise: commas, whitespace, trailing `(N)`.
**T7** Count prefixes: `3 dc`.
**T8** Groups: `(dc, inc) x 6`, `*dc 2, inc* rep`, `[...]`.
**T9** Line prefixes: `Row 3:`, `Rows 7-12:`, and **bare lines with no prefix** (common in pasted blog patterns).
**T10** Declared-count capture, optional. `Row 3: (dc, inc) x 6 (18)` → declared 18; without `(18)` → null.

### Phase 4 — Verifier
**T11** Fold a flat row, no turning chain. `(dc, inc) x 6` over 6 → 18.
**T12** Thread counts across rows. Error only where it breaks.
**T13** Mode detection: anchored / unanchored / mixed.
**T14** `CR006` declared vs computed, both numbers (Mode A).
**T15** `ch 1, turn` — 0 consumed, 0 produced.
**T16** `ch 3 (counts as first tr)` — produces 1.
**T17** `CR007` inconsistency — warning severity.
**T18** `skip`. `dc 2, skip 1, dc 2` consumes 5.
**T19** `CR010` unresolvable repeat → unverifiable, not guessed.
**T20** `CR008` drift detection across straight runs.
**T21** `CR009` implausible trajectory — generous thresholds, warning only.

### Phase 5 — Preview
**T22** AST → stitch grid.
**T23** SVG renderer, UK symbols (CYC standard).
**T24** Fabric texture — crochet interlocks; not a flat symbol grid. **The differentiator.**
**T25** Craft-paper aesthetic: warm off-white, yarn tones, thin ink, soft shadow. Notebook page, not dashboard.

### Phase 6 — Web app (static, browser-only)
**T26** Two-pane: paste box left, verdict + preview right.
**T27** Mode banner: "Checking against printed counts" vs "No printed counts — checking consistency only". **Must be unmissable.**
**T28** Live re-verify, debounced.
**T29** Click diagnostic → highlight source span.
**T30** Verdict footer: high confidence vs partial, and what was skipped.

---

## Files

```
packages/core/src/
├── notation/stitches.ts       # UK dictionary
├── notation/lookup.ts         # lookupUK + CR003 suggestions
├── parser/tokenise.ts
├── parser/parse.ts            # lines, groups, repeats, optional counts
├── verify/row.ts              # RowState fold + turning chains
├── verify/mode.ts             # anchored/unanchored/mixed detection
├── verify/drift.ts            # CR008, CR009
├── verify/diagnostics.ts      # CR001-CR010
├── render/grid.ts
├── render/svg.ts
└── __tests__/
apps/web/src/App.tsx          # static build, no backend
spikes/001-patterns/          # Emma's 3 patterns as fixtures
spikes/003-render/
```

## UK row stitch dictionary (v1)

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

---

## Validation

- **Unit:** every dictionary entry round-trips. Every diagnostic has a trigger test **and** a near-miss test that must not trigger.
- **Golden files:** Emma's 3 patterns are fixtures; expected diagnostics are acceptance criteria.
- **False positives are release blockers.** A wrong red squiggle in a crafting tool destroys trust faster than a missed error.
- **Usefulness test:** show Emma a known-bad pattern. Ask whether the output *helped*. Correct-but-unhelpful is a failed v1.
- **Honesty test:** paste a pattern with no printed counts and confirm the UI never implies it validated against the designer's claims.

## Risks

| Risk | Severity | Mitigation |
|---|---|---|
| **All Emma's patterns are Mode B** — weaker promise than expected | **High** | Spike 1 answers it before the UI is built |
| **No validated pain** — she may not hit bad patterns often | **High** | Usefulness test; don't polish before it passes |
| Turning chains un-inferable | High | `CR007` warning-only; explicit setting fallback |
| Fabric render looks wrong | High | Spike 3 kills it early |
| Over-claiming in Mode B | High | Unmissable mode banner; `CR010`; confidence footer |
| Scope creep into OCR/URLs | Med | Explicitly cut above; revisit only with evidence |

## Open questions

1. **Phone or laptop?** She pastes from Pinterest — probably a phone. That reshapes Phase 6 (paste on mobile is different, and a two-pane layout won't fit).
2. Has she ever actually hit a bad pattern, or is this preventative? (Affects how we talk about it.)
3. Would she want to save a checked pattern, or is throwaway right?

## Definition of done for v1

Emma pastes a Pinterest pattern, gets an honest verdict — "counts check out", "row 7 is wrong", or "no printed counts, but here's what the shape does" — and a preview she recognises. Nothing more.
