# StitchCheck app

A working, dependency-free static app. Open `index.html` over HTTP
(`python3 -m http.server`) — not `file://`, because it loads two local scripts.

```
app/
├── core.js     parse pasted pattern -> per-row stitch counts + confidence
├── render.js   draw the shape: flat / in the round / seamed
├── index.html  the UI (vanilla JS, no build step)
├── verify.js   Playwright checks: console errors, overflow, state agreement
└── shots.js    viewport screenshots for design review
```

## What it does

1. Paste a pattern.
2. Every row gets a stitch count — verified against the pattern's own count
   where it printed one, worked out from the stitches where it didn't.
3. Each piece is drawn as a stitch chart.
4. She can declare how the piece is made, which changes the drawing and
   **never the numbers**.

## Confidence states, and why there are four

| State | Meaning |
|---|---|
| **Matches** | We computed it, and it equals the printed count |
| **Worked out** | No printed count; computed, and every row above was clean |
| **As printed** | There was a printed count but we could not independently compute it — **copied, not checked** |
| **Not sure** | We cannot compute it, or an earlier row broke |

`As printed` exists because the first implementation called these "Matches".
It had not checked them. A validator that claims to have verified what it
couldn't parse is worse than no validator.

## Bugs this code has already survived

Recorded because they were all the same class and all caught by measurement,
never by looking:

1. **`ch 8 ... sc in each ch` computed 8, not 7.** Off-by-one at row 1 poisons
   every later row. Now explicit.
2. **`turn` was treated as unknown content**, marking every row unparseable.
   The filler list is now generous on purpose: prose must never be fatal.
3. **Declared-but-uncomputed rows were reported as matches.** See above.
4. **The summary said "the pattern didn't print counts"** when all 36 rows had
   printed counts. The branch tested the wrong variable.
5. **Flexbox `justify-content:center` made half a wide chart unreachable.**
   A centred flex item wider than its container overflows on *both* sides and
   the left half cannot be scrolled to. Centring is now `margin:0 auto`.
6. **`<img>`/`<svg>` with an intrinsic width blew out a grid track**, silently
   collapsing two columns into one. `min-width:0` plus `flex:0 0 auto`.
7. **Pan hint measured before layout tick**, so it never appeared.
8. **Radio state and drawing held state in two places** and disagreed for a
   frame — visible in a screenshot. One `selected` object is now the only
   source of truth.

## Verified

`node verify.js` against a 390×844 viewport:

- 36 rows parsed from Emma's real pattern, all four sections
- zero console errors
- zero horizontal page overflow
- all radios wrapped in labels, all SVGs have `aria-label`
- no text fails WCAG AA contrast
- a deliberately broken count is caught and flagged

## Known limits

- **The 3D is a schematic, not a render.** Occlusion, walls and stitch
  direction give a real sense of volume with no invented lighting. It is not
  photoreal, and adding a gradient would make it prettier and less honest.
- Growth-after-joining for seamed pieces isn't modelled.
- Turning-chain arithmetic isn't implemented yet; it needs real samples.

## Turning chains

Implemented against the Craft Yarn Council's published rule, not intuition:

> "When working Row 3 and all following rows in single crochet, never count
> the turning ch-1 as a stitch."
> "Unless your pattern tells you otherwise, on all stitches taller than a
> single crochet, the turning chain is counted as the first stitch."

The subtlety that cost two wrong implementations: **the turning chain changes
the count on row 1, but not on later rows.**

- Row 1 of dc: `ch 32, dc in 3rd ch` -> 30. The two skipped chains *are* the
  first stitch, so the foundation chain is two longer than the stitch count.
- Row 2 onward of dc: `dc across` -> same width as the row below. The turning
  chain *stands in for* the first stitch rather than adding one.

First implementation treated "chain counts" as "+1 every row", which made a
correct constant-width dc pattern diverge by one stitch per row — the exact
false positive the feature was meant to prevent. Second implementation
over-corrected to "never adds", breaking row 1.

Run `node test-turning-chain.js` — 25 assertions covering foundation chains in
both dialects, constant-width stability across four stitch types, deliberate
mismatches still being caught, and Emma's real pattern unchanged.
