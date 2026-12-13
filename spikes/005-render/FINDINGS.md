# Spike 005 — Rendering the shape

**Question:** how do you visualise a crocheted piece, when a pattern is a list of stitch counts and the piece might be flat *or* three-dimensional?

**Short answer:** you draw what the pattern actually determines — the row widths — and you refuse to imply the rest. **B (stitch grid) is the shippable rendering.** C (implied 3D solid) is a trap and is documented here so nobody builds it.

---

## The actual problem (not the one it looks like)

The tempting framing is "3D is hard". It isn't. A surface of revolution from a list of row widths is trivial geometry, and the beard is genuinely round, so it would render correctly.

**The hard part is that the pattern doesn't say which pieces are round.**

Emma's pattern contains exactly the same kind of data for both pieces:

```
Row 3: Inc twice, sc 7, inc twice (15 sts)      <- flat panel
Rnd 7: Sc 5, inc in next 3 sts, sc 11 ... (34)  <- round beard
```

Both are "a row of N stitches". One is a flat sheet; one is a cross-section of a dome. **The only signal is `Row` vs `Rnd`, and real patterns use both words for both things.** We cannot tell flat from round from the text, so any 3D reconstruction is a guess wearing a fact's clothes.

That's the constraint. Everything below follows from it.

---

## Three candidate renderings, same data

`variants.py` renders all six (2 pieces × 3 styles). `compare.png` shows them side by side.

### A — Silhouette (one bar per row)
Exact. Honest. **Reads as a bar chart, not as crochet.** A vision pass described the panel as "a stack of planks or a stepped pyramid", and the beard as "a tiered cake". That's the failure: technically correct, and it doesn't look like anything she's making.

### B — Stitch grid (one cell per stitch) ✅
Same silhouette, but every stitch is drawn as a cell. **This is the difference between a chart of numbers and a drawing of fabric.** Same data, same geometry, dramatically more legible as crochet. The vision pass called it "the most understandable, a clear and accurate representation of the stitch count and shape."

It also does something A can't: **the grid is countable.** She can see where a stitch boundary falls, which is the thing crochet charts exist for.

### C — Implied solid (surface of revolution) ❌
Renders the rows as ellipses stacked into a 3D body. On the beard it works — genuinely looks round, because it *is* round. On the panel it produces "a convex, dome-like 3D object" for something that is flat: **a confident visual lie.**

This is the trap, and it's worth being explicit about why it's tempting: **it looks the most impressive and it is the most wrong.** It is right for exactly one of the two pieces in this pattern, and we had no way to know which before drawing it.

---

## Consequences for the plan

1. **Ship B.** One cell per stitch, centred, one row per line. Grid first, symbols layered on later (unchanged from the earlier decision).
2. **Never draw volume.** No shading, no ellipses, no perspective. The moment the render implies roundness, it's asserting something the parser didn't verify.
3. **Row order is the only axis.** These are laid out flat, as a chart. That's correct for panels and *also* the honest thing for round pieces — a round piece worked flat and drawn flat still shows its growth correctly.
4. **`Row` vs `Rnd` is a hint, not a fact.** Worth showing in the table. Not worth branching the renderer on.
5. **Confidence belongs in the edge, not in shading** — a jagged edge where we're unsure, as already planned. Shading would fight the grid.

---

## The honest limitation, stated plainly

The beard is a dome. **B will draw it as a flat widening staircase.** That is a real loss of information, and there is no fix available from the pattern text alone.

Options, in order of honesty:

| Option | What it costs | Verdict |
|---|---|---|
| Draw it flat, say nothing | She may misread it as flat | **Not acceptable** — silently wrong |
| Draw it flat, caption "shape shown flat" | One line of copy | **Ship this.** Cheap and honest |
| Ask her "is this piece round or flat?" | One tap, but requires her to know | Reasonable, but adds a question |
| Infer from `Rnd` + magic ring | Free, usually right | **Ship as a hint, flag when guessing** |
| Draw 3D | Looks great, sometimes lies | **No** |

The caption is the thing. "Shown flat — this one's worked in the round" is four words and makes the render trustworthy instead of merely pretty.

---

## What the spike got wrong first (recorded, because it recurs)

My first silhouette renderer had the panel cells running to x=282 inside a 260-wide `viewBox`. SVG clipped it silently, and a vision pass reported the image as fine. Caught only by summing the rect extents numerically.

**Rule: validate generated SVG geometry arithmetically.** `max(x + width) <= viewBox width`. A clipped SVG and a correct one look identical to both eyes and vision models.

Second, smaller: a vision pass read the symmetric beard as asymmetric. It was wrong — every row had equal left and right gaps. Worth knowing that vision descriptions of diagrams are unreliable in both directions, so **numbers, not impressions, are the check.**
