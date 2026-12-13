# StitchCheck — Crochet Pattern Validator + Visualiser: Plan v6

> **Status:** Disposable. v6 supersedes v5. **Two headline features, not one.**
> Driven by a real pattern (see `docs/sample-pattern-01.md`). That sample invalidated six v5 assumptions. Read the sample findings before this plan.

**Goal:** Emma pastes in a crochet pattern she found online. StitchCheck tells her **how many stitches every row should have**, flags rows that don't reconcile, and **draws the fabric**.

**SME / UAT:** Emma. Phone/tablet. Pastes from Pinterest/blog.
**Delivery:** Mobile-first static web page. Paste in, read out, see it.

---

## What the real pattern changed

Emma's sample (`docs/sample-pattern-01.md`) is **arithmetically correct on all 24 lines**. It also breaks v5 in six places:

| # | v5 assumed | Reality |
|---|---|---|
| 1 | UK terms only | Sample is **US** (`sc`, `inc`, `dec`, `MR`). A UK-only parser rejects it at line 1. |
| 2 | Rows only | Sample has **rows AND rounds** — panels in rows, beard in a magic ring with `*...* repeat from * once more`. |
| 3 | Counts usually absent | Sample prints `(N sts)` on **every reconstructible line**. |
| 4 | `inc` is 1→2 | `inc in next 3 sts` is **1 cons/1 prod each, repeated** — appears 18×. Also `dec twice`, `inc twice`. |
| 5 | One op per comma | `Inc twice` and `*...* once more` are **multipliers**, and `inc in next 3 sts` is a scoped repeat. |
| 6 | Every line is instruction | Most text is prose: `Tie off.` `Stuff lightly.` `Set aside.` `Place a stitch marker...` |

**Consequence:** a parser that errors on unexpected text is dead on arrival. **Graceful skipping is priority one**, not a nicety. Unknown prose → `skipped` line, never a hard failure.

---

## The two headline features

### A. Report the counts (validator)

Most free Pinterest/blog patterns don't tell you how many stitches you should have. Emma counts by hand and loses track.

```
Row 1   ch 8, sc in 2nd ch from hook       7 sts
Row 2   inc twice, sc 3, inc twice        11 sts
Row 3   inc twice, sc 7, inc twice        15 sts
```

When the pattern *does* print counts, we check them. When it doesn't, we supply them. **Same table either way** — that's the product.

### B. Draw the fabric (visualiser)

A shape she recognises. This is not decoration — it does three jobs the validator can't do alone:

1. **It's the parser's debugger.** If the render is 21 stitches wide at row 14 and the pattern says 21, that's independent confirmation. Without it, the only evidence my parser is right is my parser saying so.
2. **It's dialect-proof.** Shape doesn't care whether you call it `sc` or `dc` — one stitch is one stitch. If the silhouette is right, the tool understood, even if the vocabulary differs.
3. **It makes uncertainty visible.** `uncertain` becomes a **jagged edge**, not a warning icon. She sees where it went wrong instead of reading about it.

**The two features reinforce each other.** Numbers without a picture are untrustworthy; a picture without numbers is a doodle. Together, each one audits the other.

### Render mode — decision needed

| Mode | What it looks like | Cost | Risk |
|---|---|---|---|
| **Grid** | Each stitch a cell. Honest, exact, shows count and structure. Looks like a spreadsheet. | Low | Doesn't look like crochet |
| **Symbol chart** | Real CYC crochet symbols, like the Pinterest diagrams she reads | 3–4× | Every stitch type needs an accurate symbol; wrong symbols are worse than none |
| **Hybrid** | Grid for counting, symbol overlay for stitch type | Medium | Best of both, more work |

**Provisional: Hybrid, built grid-first.** Ship the grid, add symbols on top. But this is Emma's call — if what she wants is the chart look, grid-only is wasted work. **Ask her with a sketch of each.**

**Tested — see `spikes/005-render/`.** A per-row silhouette reads as a bar chart, not as crochet ("a stack of planks"). Adding one cell per stitch fixes it: same data, same geometry, reads as fabric, and becomes countable. **Grid cells are the minimum viable render; a plain silhouette is not good enough.**

### The 3D question — resolved by asking

The piece may be flat (panels) or round (beard). The pattern text **does not reliably distinguish them** — `Row` vs `Rnd` is used inconsistently, and both pieces have identical data shape ("a row of N stitches").

**Resolution: let Emma declare it.** She knows. Asking beats guessing and beats captioning. See `spikes/006-round/`.

**Three modes, not a "3D" checkbox** — "join up" is at least three different objects:

| Mode | Meaning | Geometry |
|---|---|---|
| **Worked flat** (default) | rows back and forth | existing flat chart |
| **Worked in the round** | rounds close on themselves | rows are rings, radial growth |
| **Worked flat, then sewn** | sheet joined after | flat widths, a seam not a curve |

**Hard invariant:** declaring roundness must not change a single stitch count. Asserted in `spikes/006-round/render3d.py`. The selector is cosmetic-only, and the UI says so ("unchanged" beside every number).

**Honesty machinery, all mandatory:**
- Flat is the default; 3D never appears uninvited.
- Badge: *"Joined-up view is what you told us — not what we worked out"* — a **supplied** claim, visually distinct from a computed one.
- Ask "How is this piece made?", never "render as surface of revolution?".
- **No shading, ever.** Measured: occlusion + stitch direction get a real (if modest) 3D read with zero invented information. A gradient reads better and *is* the confident-lie failure mode. Skip it.

**Measured ceiling:** the 3D view is better than flat for round pieces and is not photoreal. An independent pass still called it "stacked ellipses" at 390px. That is the honest limit of drawing from counts alone.

**Two layout rules learned the hard way:** captions live in HTML, never as `<text>` in a sized-to-geometry SVG; and `min-width:0` on any grid item holding an SVG with intrinsic dimensions.

---

## The trust problem (load-bearing)

A computed count is only as trustworthy as every row before it. If row 3 is wrong, rows 4–20 are confidently wrong.

Every reported count carries a marker:

| Marker | Meaning | In the render |
|---|---|---|
| **confirmed** | Reconciles with the printed count on this line | Solid edge |
| **computed** | Derived, every preceding row reconciled cleanly | Solid edge |
| **uncertain** | Derived, but an upstream row was unverifiable or flagged | **Jagged edge** |

**Never show an unqualified number** once confidence has broken upstream.

**Note from the sample:** `Row 1: ch 8, starting in 2nd ch from hook, sc in each ch (7 sts)` — the chain isn't a stitch row, and `2nd ch from hook` costs one. An off-by-one at row 1 poisons all 21 rows. **Chain-start parsing is a correctness hotspot, not a detail.**

---

## Dialect: detect, show, and let her override

The sample is US. Emma says UK. Both must work.

```
US: sc  dc   hdc  tr   sl st  inc  dec
UK: dc  tr   htr  dtr  ss     inc  dec
```

### The key insight: a wrong guess never breaks the counts

US `sc` == UK `dc` == 1 consume / 1 produce. **The arithmetic is identical; only the name and the rendered height differ.** A misdetection mislabels the picture. It does not produce wrong numbers. This is why detection is safe to ship.

### Detection: unambiguous-token scoring

Vocabularies barely overlap, so most cases are decided outright:

| Signal | Reads as | Why |
|---|---|---|
| `sc` present | **US** | not a UK term |
| `hdc` present | **US** | not a UK term |
| `sl st` present | **US** | UK writes `ss` |
| `htr`, `dtr`, or `ss` present | **UK** | not US terms |
| `sc`/`hdc` **and** `htr`/`ss` both present | **mixed** → banner, pick majority, flag it |

**Count occurrences, not just presence** — a pattern with twelve `sc` and one stray `tr` is US.

**Proven, not assumed:** `spikes/004-dialect/` scores five cases correctly, including
refusing to guess on the UK transposition of Emma's own pattern. Read `FINDINGS.md`
before implementing — it contains a parser bug that matters.

**Token substitution must happen on word boundaries, never on space-padded strings.**
`" sc "` misses `Sc,` at the start of a segment, and patterns do this constantly.
The first transposition attempt silently scored a UK pattern as US because of it.

### The `dc` trap (the real case, not an edge)

`dc` and `tr` are **shared spellings with different meanings**: US `dc` is the same stitch as UK `tr`. A pattern using only `dc`/`tr`/`inc`/`dec` is **genuinely undecidable from vocabulary alone**.

That is not rare — it's probably the most common pattern shape after `sc`-heavy ami.

So for `dc`-only patterns:

> **"Could be either. The counts are the same; the picture differs."** + two live toggles.

Say that plainly. Don't guess and don't pretend certainty we don't have.

### Both mechanisms, in this order

1. **Auto-detect on paste.** Runs immediately, no prompt.
2. **Banner states the read**, not hidden in settings — `Reading as US — found sc, hdc` / `Reading as UK — found htr`.
3. **One-tap flip**, re-verifies and re-renders instantly. Counts barely move; the picture changes.
4. **Manual override is sticky.** Once she flips, detection stops touching that paste. Silent re-detection on the next keystroke is the thing that makes auto-detect maddening.
5. **Ambiguous** → no default chosen quietly. Both toggles, one line of explanation.
6. **`dialectBasis` recorded** on the report: `detected` | `user` | `ambiguous`. The UI and the golden tests both need to know which.

`CR003` therefore stops meaning "unknown abbreviation" and becomes **"this looks like the other dialect — switch?"** — an offer, never a rejection.

Height affects the **render only** (symbol height, row spacing). It never affects a count.

---

## Rows and rounds

Both supported. The sample needs it.

| Construct | Example | Handling |
|---|---|---|
| Row | `Row 3: ... ch 1, turn` | Flat. Fold across width. |
| Range | `Rows 8-14: sc in each st (21 sts)` | Expand to 7 identical rows |
| Round (flat-ish) | `Rnd 3: sc, inc, sc 3...` | Same fold, no turn |
| Round (spiral, MR start) | `Rnd 1: work 6 sc into a MR` | Fold with **initial width 0**, not 1 |
| Join-and-turn round | `...through both layers. Continue to round 16` | `CR010` — the geometry changes, we can't infer it |

**Magic ring = width 0 → 6.** Different initial state from a chain start. Both needed.
**Cross-section transitions** (`flatten top edge, insert hook through both layers`) are declared un-inferable → `CR010`, stated never guessed.

---

## Grammar (v6 — what the sample actually requires)

```
line        := [label] ":" body
label       := "Row" N | "Rows" N "-" M | "Rnd" N | "Rnds" N "-" M
body        := segment ("," segment)*
segment     := repeat | scopedRepeat | atom | prose
atom        := [count] op
repeat      := "*" body "*" ("once more" | "x" N | "repeat" N "times")
scopedRepeat:= atom "in next" N "sts"        # 'inc in next 3 sts' = 3 × (1→2)
multiplier  := "twice" | "x" N | N "times"   # postfix on any atom
prose       := anything else → skipped, logged, never fatal
```

**Postfix multipliers are the trap:** `Inc twice` = two `inc` (consumes 2, produces 4). `Dec twice` likewise. These change the count and are trivially mis-parsed as a single op.

**`inc in next 3 sts`** = three separate `inc` over three stitches: consumes 3, produces 6. Verified against the sample: row 4 `Sc, inc in next 3 sts, sc 2, inc in next 3 sts, sc` over 10 → 16. ✓

### Prose handling (priority one)
- Matched against a known-prose dictionary (`tie off`, `set aside`, `stuff lightly`, `weave in`, `fasten off`, `place a stitch marker`...).
- Unknown text → **skipped line**, shown greyed in the table as "not an instruction", never an error.
- A line with *some* parseable ops and *some* prose → parse the ops, skip the rest, note it.

---

## Correctness evidence from the sample

Manually verified, all 24 lines reconcile:

**Panels (21 rows)** — 7→11→15→17→19→19→21→(21×7)→19→19→17→15→11→7→5. Every printed count matches.
**Beard (9 unique rows)** — 6→8→10→16→22→28→34→34→40→(40×6). Every printed count matches.

This is a **golden file**. It is also a warning: a correct pattern gives the validator nothing to find. **On a clean pattern the visualiser is the whole deliverable.** That's why both features matter.

---

## Diagnostics

### Errors — something is definitely wrong
| Code | Meaning |
|---|---|
| `CR001` | Row works more stitches than available |
| `CR002` | Row works fewer stitches than available |
| `CR006` | Declared ≠ computed — **names both numbers** |
| `CR005` | Repeat count doesn't divide the width |

### Warnings — might be wrong, don't know
| Code | Meaning |
|---|---|
| `CR003` | Vocabulary looks like the other dialect — offer switch, don't reject |
| `CR004` | Unbalanced `*` / `()` / `[]` |
| `CR007` | Turning chain inconsistency |
| `CR008` | Drift in a straight section |
| `CR009` | Implausible shape trajectory |
| `CR010` | **Unverifiable — stated, never guessed** (cross-section joins, unclear phrases) |

Nothing outside `CR001`–`CR006` is presented as "this pattern is broken".

---

## Model

```ts
type Dialect = 'UK' | 'US';

type StitchOp = {
  token: string;
  consumes: number;
  produces: number;
  height: 0|1|2|3;      // ch=0, dc/sc=1, htr/hdc=2, tr=3, dtr=4
  dialect: Dialect | 'both';
};

type Confidence = 'confirmed' | 'computed' | 'uncertain';

type RowReport = {
  line: number;
  label: string | null;          // 'Row 3', 'Rows 8-14'
  expandedFrom: string | null;   // 'Rows 8-14' when this is one of 7
  kind: 'row' | 'round' | 'chain-start' | 'prose' | 'unverifiable';
  initialWidth: number | null;   // 0 for magic ring, null for chain-start
  computedCount: number | null;
  declaredCount: number | null;
  confidence: Confidence;
  turningChain: 'counts' | 'does-not-count' | 'unspecified';
  skipped: string[];             // prose spans we ignored
  notes: Diagnostic[];
};

type PatternReport = {
  dialect: Dialect;
  dialectBasis: 'detected' | 'user' | 'ambiguous';
  dialectEvidence: { us: string[]; uk: string[] };  // tokens that drove the call
  mode: 'anchored' | 'unanchored' | 'mixed';
  rows: RowReport[];
  diagnostics: Diagnostic[];
  overall: 'clean' | 'problems' | 'partial';
};
```

`confidence` propagates forward: once a row is `uncertain`, every subsequent derived row inherits it until re-anchored.

---

## Mobile-first

- **Single column.** Verdict, counts, then render (tab or scroll).
- **Paste is the primary action.** Auto-focus, ≥16px font or iOS zooms and the page jumps.
- **Counts table scrollable**, sticky row labels, trust markers inline.
- **No hover states** — thumb-only.
- **PWA shell**, works offline after first load.
- **Render at phone width is an open risk** (Spike 3). A 21-stitch row on a phone may need zoom/pan.

---

## Phases

### Phase 1 — Skeleton
**T1** Monorepo (`packages/core`, `apps/web`), `tsc --noEmit` clean.
**T2** Core + vitest smoke test.

### Phase 2 — Dictionary (dual dialect)
**T3** `StitchOp` + UK/US tables with paired tokens.
**T4** `lookup(token, dialect)`, case-insensitive; `dc2tog` is one op.
**T5** **Dialect scoring**: count unambiguous tokens (`sc`/`hdc`/`sl st` → US; `htr`/`dtr`/`ss` → UK); majority wins.
**T6** `ambiguous` verdict when only shared tokens (`dc`, `tr`, `inc`, `dec`, `ch`) appear — no silent default.
**T7** Sticky user override: once flipped, detection is suppressed for that paste.
**T8** `CR003` offer-switch, never reject. Unit tests: US pattern, UK pattern, `dc`-only pattern, genuinely mixed pattern.

### Phase 3 — Parser (sample-driven)
**T9** Line splitting + label parsing (`Row`, `Rows N-M`, `Rnd`, `Rnds N-M`, bare).
**T10** Tokenise: commas, whitespace, trailing `(N sts)` / `(N)` / `- N sts`.
**T11** Count prefixes: `sc 3` vs `3 sc`.
**T12** **Postfix multipliers**: `twice`, `x N`, `N times`.
**T13** **Scoped repeat**: `inc in next N sts` → N × inc.
**T14** Star repeats: `*...* repeat from * once more`, `*...* x N`.
**T15** Parenthetical groups `(dc, inc) x 6`, `[...]`.
**T16** **Prose dictionary + graceful skip.** Unknown text never fatal.
**T17** Declared-count capture, multiple formats, optional.
**T18** Row range expansion (`Rows 8-14` → 7 rows).

### Phase 4 — Verifier
**T19** Fold a flat row → `computedCount`.
**T20** Initial width: chain-start vs magic ring (0).
**T21** Thread counts → `RowReport[]`.
**T22** Mode detection (anchored/unanchored/mixed).
**T23** **Confidence propagation** + re-anchoring. Test: break row 3 → rows 4+ `uncertain`.
**T24** `CR006` declared vs computed, both numbers.
**T25** `ch 1, turn` = 0/0. `ch 3 (counts as first tr)` = produces 1.
**T26** `CR007` turning chain warning.
**T27** `skip`, `ss`, `dc2tog` arithmetic.
**T28** `CR010` unresolvable → `computedCount: null`, `uncertain`.
**T29** `CR008` drift, `CR009` trajectory (generous thresholds).

### Phase 5 — Visualiser
**T30** AST → stitch grid (width per row, alignment). **One cell per stitch** — a per-row bar is not sufficient.
**T31** Grid renderer, SVG. **Validate geometry arithmetically** (`max(x+width) ≤ viewBox width`); clipped SVGs look correct to eyes and vision models.
**T32** Confidence → solid vs **jagged** edge.
**T33** Stitch symbols on top of grid (hybrid mode).
**T34** Fabric texture / craft-paper palette. **No shading, no volume** — see "The 3D question".
**T35** "Shown flat — worked in the round" caption for `Rnd` sections.
**T36** **Phone-width legibility pass.** May force zoom/pan or symbol-only.

### Phase 5b — Joined-up (user-declared 3D)
**T37** Three-way "How is this piece made?" selector: flat / in the round / flat then sewn. Default flat.
**T38** Ring renderer: rows as ellipses, radial growth, occlusion + stitch-direction ticks. **No gradient.**
**T39** Seamed renderer: rectangular grid with dashed same-seam edges.
**T40** Supplied-claim badge — hollow marker, "what you told us, not what we worked out".
**T41** **Assert count invariance across all three modes** (test, not a comment).
**T42** Captions in HTML, never `<text>` in a sized-to-geometry SVG.

### Phase 6 — Mobile web app
**T43** Single-column layout, paste box auto-focused, 16px+.
**T44** Counts table, sticky labels, tap targets, trust markers.
**T45** Render tab with zoom.
**T46** Dialect banner: states the read, one-tap flip, sticky override.
**T47** Live re-verify, debounced.
**T48** Tap diagnostic → highlight source line.
**T49** PWA shell.

---

## Golden files

| File | Content | Assertion |
|---|---|---|
| `sample-pattern-01` | Emma's crab/gnome-style pattern (24 lines, US) | All counts match printed; dialect detected US; prose skipped cleanly; `Rows 8-14` expands to 7 |
| `sample-01-broken` | Same with one stitch removed from row 3 | Rows 4+ `uncertain`; `CR006` on row 3 |
| `sample-01-uk` | Transposed to UK terms | Same counts, dialect detected UK |
| `sample-01-uncounted` | Counts stripped out | Counts computed, none `confirmed` |

---

## Risks

| Risk | Severity | Mitigation |
|---|---|---|
| **Prose-heavy patterns break the parser** | **High** | T14 graceful skip; prose never fatal; grey in table |
| Counts confidently wrong upstream | High | Confidence propagation; jagged render edge |
| Render symbol set wrong for a stitch | High | Grid first; symbols only where the op is confidently identified |
| Phone-width render unusable | High | Spike 3 at phone width; zoom/pan fallback |
| Dialect misdetection | Medium | Banner + one-tap flip; arithmetic is identical anyway |
| Turning chains un-inferable | Medium | `CR007` warning only |
| Scope creep | Medium | No OCR, no URL fetch, no accounts, no backend |

---

## Open questions (now fewer)

1. Where do her patterns come from — mostly US-notation Pinterest, or UK blogs? (Sets the sticky default for `dc`-only patterns.)
2. Does she count as she goes and wants to check, or just wants the numbers supplied?
3. Does a `dc`-only pattern ever show up? If yes, she'll meet the ambiguous banner early and it needs to be friendly, not a quiz.

---

## Definition of done for v1

Emma pastes a pattern on her phone. She gets, for every row: the stitch count it should have, an honest marker when it isn't sure, and **a picture of the shape that matches the numbers**. Her own pattern is a golden test that passes.
