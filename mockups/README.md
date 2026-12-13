# StitchCheck — three UI directions

Three variants, each taking a **different stance** on the same brief. For Emma to look at on her phone and point at one.

Open the PNGs, or the HTML if you want to scroll and tap.

| Variant | Stance | File |
|---|---|---|
| **A. Pattern book** | Warm paper, serif, reads like a printed craft book. Counts table then render. | `a-pattern-book.html` |
| **B. Big numbers** | One number dominates. Minimal chrome, maximum legibility. Counts only. | `b-big-numbers.html` |
| **C. Working copy** | Dark, tactile, rows as tap targets. She ticks rows off as she works. | `c-working-copy.html` |

All three: 18px+ body, 48px+ tap targets, no jargon, no error codes, paste box never cleared, dialect banner with one-tap flip.

---

## Head to head

| | A. Pattern book | B. Big numbers | C. Working copy |
|---|---|---|---|
| **Reads as** | Craft reference | Instrument | Tool in hand |
| **Best at** | Trust and calm | One number, instantly | Use during crocheting |
| **Worst at** | Busy — table + render competes | No render at all in this cut | Dark = worse in daylight, worse for ageing eyes |
| **Render** | Yes, ruled grid | Minimal, block | Yes, outline |
| **Scanning counts** | Good (table) | Best (huge figures) | Good (cards) |
| **Phone-realistic** | Yes | Yes | Yes, but dark |
| **New concepts she must learn** | None | None | "tick a row off" + sticky bar |
| **Risk** | Feels like a document, might not feel "interactive" | No picture — loses the visualiser premise | Adds a workflow she didn't ask for |

---

## Recommendation

**A, with B's hero number borrowed.**

Reasoning:

- **A is the only one that delivers both halves of the product.** The counts table and the render sit on the same page, in that order. B has no real render; C buries it.
- **The craft-reference look is doing real work for this user**, not just aesthetics. NN/g's finding is that older users feel the internet is "skewed towards not my demographic" — a page that looks like a pattern book is addressing that directly.
- **B's single dominant number is genuinely better than A's table row** for the moment she wants to check *this* row. Steal it: put the current row's count large above the table.
- **C's tap-to-tick is a real idea but it's a different product** — a working tracker, not a checker. Park it. It's also dark, which fights the daylight/craft-paper premise and is worse for ageing vision.

### What changes if she picks something else

- **Picks B:** we commit to "counts are the product, render is secondary" and can cut the renderer from v1 entirely. Faster to ship, weaker product.
- **Picks C:** she wants to use it *while crocheting*, not before. That's a workflow finding worth more than the mockup — it would move the whole feature set toward row tracking and away from validation.

---

## Deterministic findings from building these

1. **SVG grid overflowed by 22px silently.** Cells ran to x=282 inside a 260-wide viewBox; SVG clips without complaint and a vision pass reported it as fine. Caught by summing rect extents. Fixed with a proper viewBox. **Any generated SVG needs its geometry checked numerically, not just eyeballed.**
2. **"Not sure" amber failed WCAG AA at 4.45:1** — caught by `npx @google/design.md lint`, on the most important state in the app. Changed `#9A6A15` → `#8E6110` (5.12:1). A hand-picked palette would have shipped that.
3. **The counts-then-render order is not negotiable** in any variant: the counts are the product, the render confirms them.

---

## What to actually ask her

Not "which do you like". Ask:

1. **"What does this tell you?"** — hand her variant A with her own pattern in it. If she can't say in five seconds, the layout is wrong.
2. **"Which would you use while you're actually crocheting?"** — this separates A from C honestly.
3. **"Is the picture useful, or would you rather just have the numbers?"** — if the answer is numbers-only, B wins and we save weeks.
