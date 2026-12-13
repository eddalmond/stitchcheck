# StitchCheck — Crochet Pattern Validator: Plan v5

> **Status:** Disposable. v5 supersedes v4. **The headline feature changed.**

**Goal:** Emma pastes in a crochet pattern she found online. StitchCheck tells her **how many stitches every row should have**, flags rows that don't reconcile, and previews the fabric.

**SME / UAT:** Emma. UK terms. Rows. Phone/tablet. Most patterns have no printed counts, some do.
**Delivery:** Mobile-first web page. Paste in, read out.

---

## The headline feature: report the counts

v4 treated printing row counts as a *diagnostic detail*. It should be **the product**.

Most free Pinterest/blog patterns don't tell you how many stitches you should have. Crocheters count by hand, write it in the margin, and lose track. Recentring on:

```
Row 1   ch 31, dc in 2nd ch from hook      30 sts
Row 2   ch 1, turn, dc across              30 sts
Row 3   ch 1, turn, dc 4, inc, dc 20        31 sts
Row 4   ch 1, turn, dc 5, inc, dc 20        32 sts
```

**That's the whole product.** The pattern didn't say any of those numbers. StitchCheck did.

Everything else — errors, drift, preview — hangs off this. It also works with **zero** printed counts, which is the common case.

### The trust problem (and why it must be designed, not ignored)

A computed count is only as trustworthy as every row before it. If row 3 is wrong, rows 4–20 are confidently wrong.

So every reported count carries a trust marker:

| Marker | Meaning |
|---|---|
| **confirmed** | Reconciles with the printed count on this line |
| **computed** | Derived, and every preceding row reconciled cleanly |
| **uncertain** | Derived, but an earlier row was unverifiable or flagged |

Visually: `30 sts` vs `30 sts` vs `30 sts ⚠`. **Never show an unqualified number** once confidence has broken upstream.

This is the same honesty valve as before, now load-bearing.

---

## Modes, restated

| Mode | Printed counts | What we report |
|---|---|---|
| **Anchored** | Most rows have `(N)` | Counts, marked **confirmed**, plus any mismatches |
| **Unanchored** | Few or none | Counts, marked **computed**, plus drift/shape observations |
| **Mixed** | Some rows | Both — the common real case. Handle it properly. |

Mode is **detected, not chosen**. The banner still says which, but quietly — because in both cases Emma gets the thing she came for: the numbers.

---

## Mobile-first (this changes the whole UI)

She's on a phone or tablet. That means:

- **Single column.** No two-pane layout. Verdict and counts first, preview below (or on a tab).
- **Paste is the primary action.** Big target, auto-focus, `inputmode` set appropriately.
- **Counts as a scrollable table**, sticky row numbers, generous tap targets.
- **One row per line** is how she'll read it, mirroring the pattern.
- **No hover states.** Everything must work with a thumb.
- **Font size ≥16px on the paste box** or iOS zooms on focus and the page jumps.
- **Works offline after first load.** A static PWA shell is cheap and means it works on a sofa with bad wifi.

---

## What we're NOT building

| Cut | Why |
|---|---|
| OCR / screenshot input | She pastes. Don't build vision for an assumption. |
| URL fetching | Same; also avoids scraping and paywall issues. |
| Ad-text stripping | Fallout of paste-only. |
| US dialect | UK only. `CR003` catches US patterns usefully. |
| Rounds / amigurumi | Rows only. Different verifier. |
| Charts | Written notation. |
| Storage / accounts / backend | Check-and-discard. Patterns never leave her device. |

**Still a static browser app. No backend, ever, for v1.**

---

## Model

```ts
type UkStitchOp = {
  token: string;
  consumes: number;
  produces: number;
  height: 0|1|2|3;   // ch=0, dc=1, htr=2, tr=3
};

type Confidence = 'confirmed' | 'computed' | 'uncertain';

type RowReport = {
  line: number;
  label: string | null;        // 'Row 3'
  computedCount: number | null;
  declaredCount: number | null;
  confidence: Confidence;
  turningChain: 'counts' | 'does-not-count' | 'unspecified';
  notes: Diagnostic[];
};

type PatternReport = {
  mode: 'anchored' | 'unanchored' | 'mixed';
  rows: RowReport[];
  diagnostics: Diagnostic[];
  overall: 'clean' | 'problems' | 'partial';
};
```

`confidence` propagates forward: once a row is `uncertain`, every subsequent derived row inherits it until re-anchored by a printed count that happens to match.

---

## Diagnostics

### Errors — something is definitely wrong
| Code | Meaning |
|---|---|
| `CR001` | Row works more stitches than available |
| `CR002` | Row works fewer stitches than available |
| `CR003` | Unknown abbreviation, UK-aware (`sc` → `dc`) |
| `CR004` | Unbalanced parentheses/brackets |
| `CR005` | Repeat count doesn't divide the width |
| `CR006` | Declared ≠ computed — **names both numbers** |

### Warnings — might be wrong, don't know
| Code | Meaning |
|---|---|
| `CR007` | Turning chain inconsistency |
| `CR008` | Drift in a straight section |
| `CR009` | Implausible shape trajectory |
| `CR010` | Unverifiable row — **stated, never guessed** |

Nothing outside `CR001`–`CR006` is ever presented as "this pattern is broken".

---

## Spikes (still blocking)

### Spike 1 — Emma's 3 real patterns
Now with a sharper question: **which rows print counts, and what do they look like?**
- Are counts printed as `(18)`, `- 18 sts`, `[18]`? Format matters for parsing.
- Are they on every row, first few rows, or just section ends?
- Line prefix style: `Row 1:` / `Rnd 1:` / numbered list / bare lines?
- How does it look when pasted on a phone — line-wrapped mid-row?

**This decides how well anchored detection works, which decides the confidence display.**

### Spike 2 — turning chains
Hand-label 10 UK row patterns. `ch 1` before `dc` → doesn't count; `ch 3` before `tr` → counts. Ambiguous → `CR007` warning, never error.

### Spike 3 — render legibility **on a phone**
Changed: view it on a phone screen, not a desktop. A 20-stitch swatch at phone width may be unusable. If it is, the preview becomes a zoom/pan surface or gets cut from v1.

---

## Tasks

### Phase 1 — Skeleton
**T1** Monorepo (`packages/core`, `apps/web`). `tsc --noEmit` clean.
**T2** Core + vitest, smoke test.

### Phase 2 — Dictionary
**T3** `UkStitchOp` + v1 dictionary.
**T4** `lookupUK`, case-insensitive; `dc2tog` is one op.
**T5** `CR003` UK-aware suggestion.

### Phase 3 — Parser
**T6** Tokenise: commas, whitespace, trailing `(N)`.
**T7** Count prefixes: `3 dc`.
**T8** Groups: `(dc, inc) x 6`, `*dc 2, inc* rep`, `[...]`.
**T9** Line prefixes: `Row 3:`, `Rows 7-12:`, bare lines.
**T10** Declared-count capture, optional, multiple formats.

### Phase 4 — Verifier + counts (the core)
**T11** Fold a flat row → `computedCount`.
**T12** Thread counts across rows → `RowReport[]`.
**T13** Mode detection: anchored / unanchored / mixed.
**T14** **Confidence propagation** — `confirmed` → `computed` → `uncertain` across rows. Test: break row 3, assert rows 4+ are `uncertain`.
**T15** Re-anchoring: a printed count that matches restores `confirmed`.
**T16** `CR006` declared vs computed, both numbers.
**T17** `ch 1, turn` — 0 consumed, 0 produced.
**T18** `ch 3 (counts as first tr)` — produces 1.
**T19** `CR007` inconsistency — warning.
**T20** `skip`. `dc 2, skip 1, dc 2` consumes 5.
**T21** `CR010` unresolvable → `computedCount: null`, confidence `uncertain`.
**T22** `CR008` drift detection.
**T23** `CR009` implausible trajectory — generous thresholds.

### Phase 5 — Preview
**T24** AST → stitch grid.
**T25** SVG renderer, CYC UK symbols.
**T26** Fabric texture — the differentiator.
**T27** **Phone-width legibility pass.** May force zoom/pan or a cut.
**T28** Craft-paper palette: warm off-white, yarn tones, thin ink, soft shadow.

### Phase 6 — Mobile web app
**T29** Single-column mobile layout. Paste box first, auto-focused, 16px+ font.
**T30** Counts table — sticky row labels, tap targets, trust markers.
**T31** Mode banner, understated.
**T32** Live re-verify, debounced.
**T33** Tap diagnostic → scroll to and highlight source line.
**T34** PWA shell for offline use.

---

## Files

```
packages/core/src/
├── notation/stitches.ts       # UK dictionary
├── notation/lookup.ts         # lookupUK + CR003
├── parser/tokenise.ts
├── parser/parse.ts            # lines, groups, repeats, optional counts
├── verify/row.ts              # fold + turning chains
├── verify/mode.ts             # anchored/unanchored/mixed
├── verify/confidence.ts       # trust propagation + re-anchoring
├── verify/drift.ts            # CR008, CR009
├── verify/diagnostics.ts      # CR001-CR010
├── render/grid.ts
├── render/svg.ts
└── __tests__/
apps/web/src/App.tsx          # static, mobile-first
spikes/001-patterns/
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

- **Unit:** every dictionary entry round-trips. Every diagnostic has a trigger test *and* a near-miss test.
- **Golden files:** Emma's 3 patterns → expected per-row counts are the acceptance criteria. **The counts table is the thing to check, more than the errors.**
- **False positives are release blockers.**
- **Honesty test:** break a pattern early and confirm every later count reads `uncertain`, not a bare number.
- **Usability test:** hand Emma her phone, paste a pattern, see if she finds the counts without being told where they are.

## Risks

| Risk | Severity | Mitigation |
|---|---|---|
| Counts are confidently wrong when an early row breaks | **High** | Confidence propagation (T14); never a bare number |
| Phone-width preview unusable | High | Spike 3 on a phone; cut to zoom/pan or drop from v1 |
| Turning chains un-inferable | High | `CR007` warning; explicit setting fallback |
| No validated pain | Medium | Usefulness test; she may just want the numbers, which is fine |
| Scope creep (OCR, URLs) | Medium | Cut above; revisit only with evidence |

## Open questions

1. How does she get the pattern text out of Pinterest on a phone — select-and-copy, or does it come from a blog link? (Affects paste affordance.)
2. Would she want to screenshot the pattern *and* the counts table, to refer to later? Cheap to add (nothing leaves the device).
3. Does she count as she goes, or only trust the pattern? (Tells us whether the table is a reference or a correction.)

## Definition of done for v1

Emma pastes a Pinterest pattern on her phone and gets, for every row, the number of stitches it should have — with an honest marker when we're not sure — plus a preview she recognises.
