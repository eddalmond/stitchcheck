# Spike 006 — Letting Emma declare roundness

> **Answer to the question:** yes, offer it — but the option solves the *information* problem and only partly solves the *visual* one. Both parts are measured below.

---

## Why asking is the right move

Spike 005 concluded we can't tell flat from round, because a flat panel row and a round beard round are both just "a row of N stitches". The conclusion was "draw flat and caption it".

**Asking her removes the guess entirely.** She knows she worked it in the round. One tap converts a limitation into a supplied fact. That's strictly better than a caption, and better than inference.

## Why it isn't as simple as a "3D" checkbox

"Join up" is at least three different things, and one checkbox gets two of them wrong:

| Mode | What it means | Geometry |
|---|---|---|
| **Worked flat** | Rows back and forth, not joined | The chart we already draw |
| **Worked in the round** | Every round closes on itself — a tube or dome | Rows are **rings**; growth is radial |
| **Worked flat, then sewn** | Made as a sheet, joined after | Widths are **flat width**; the join is a seam, not a curve |

They're not interchangeable: a seamed piece and an in-the-round piece of the same stitch count are *different objects*. So the selector asks **"How is this piece made?"**, with crocheter's language, not "surface of revolution".

## The invariant that holds everything together

**Declaring roundness must not change a single stitch count.** Enforced as an assertion in `render3d.py`:

```
panel: 21 rows unchanged across all 3 modes ✓
beard: 15 rows unchanged across all 3 modes ✓
```

This is what makes the selector safe. If it shifted arithmetic, the counts would become untrustworthy the moment she touched it. It only changes the picture.

---

## Does the 3D actually read as 3D? (measured, not assumed)

Spike 006's first version — bare stacked ellipses — was judged bluntly: *"it does not genuinely look 3D; it looks exactly like what it is — a series of stacked, flat ellipses."*

So I tested four cues (`shading_test.py`, `shade.png`):

| Version | Cue | Verdict |
|---|---|---|
| **T1** bare ellipses | none | Reads flat. The control. |
| **T2** occlusion | rings overlap and hide each other | *"immediately makes the object look more solid and 3D"* |
| **T3** stitch direction | ticks perpendicular to the ring, splaying at the sides | *"structural 3D rather than lighted 3D"* — works |
| **T4** gradient | invented light source | Strongest 3D cue, **and dishonest** |

**Shipped: T2 + T3.** Occlusion and stitch direction encode *geometry we actually have*. T4 encodes a light source we invented — and inventing lighting is precisely the "confident lie" failure from spike 005, just dressed better.

**Honest result:** the 3D view is better than flat for round pieces, and it is **not** photoreal. At 390px with two figures side by side, an independent vision pass still called it *"stacked ellipses... lacks shading or perspective to give it true 3D volume."*

That's the measured ceiling. Shading would raise it; shading is the compromise that makes a wrong answer look right, so we don't.

---

## The honesty machinery (the part that actually matters)

If she picks wrong, we render a convincing lie. The interface has to make that *her* lie, visibly, not our finding.

1. **Only if she asks.** Default is flat. The 3D view never appears uninvited.
2. **The badge says whose claim it is:** *"Joined-up view is what you told us — not what we worked out"*, with a hollow square matching the dialect pill. Hollow = supplied by her. Solid = computed by us.
3. **The counts table says "unchanged"** next to the numbers, so it's obvious the selector is cosmetic.
4. **The question is about making, not about geometry.** "How is this piece made?" — she can answer that. "Render as surface of revolution?" she can't.
5. **No shading.** See above.

## Two bugs, same family (recorded because it keeps happening)

1. **Caption text inside the SVG overflowed it.** Panel tube SVG is 225px wide; the caption needed 259px. SVG has no wrapping, so it silently clipped — again. Fix: **captions live in HTML, the SVG carries geometry only.**
2. **`<img>` with intrinsic width collapsed a 1fr grid to one column.** The SVG declares `width="396"`, which blew out the flex/grid track so the second figure fell below, invisible but present. Fix: `min-width:0` on the grid item plus `width:100%;max-width:100%`.

Both are the same root cause as spike 005's viewBox overflow: **intrinsic SVG dimensions don't respect the layout they're dropped into.** Numeric checks caught both; visual inspection caught neither.

---

## Files

- `render3d.py` — three modes, count-invariance assertion
- `shading_test.py` — T1–T4 cue comparison
- `selector.html` — working UI with the three-way question at phone width
- `selector.png`, `shade.png`, `review.png`

## Open

- Does she actually want this, or is flat + caption enough? **Ask before building the real renderer.**
- For a *seamed* piece, growth after joining differs — not modelled, and arguably a counts question rather than a drawing one.
- Working in joined rounds where the turning chain counts is stitch arithmetic, handled in the verifier, not here.
