---
version: alpha
name: StitchCheck
description: A crochet pattern checker that reads like a craft reference, not a software product. Paper, ink, one yarn accent, tabular numbers.
colors:
  primary: "#8C3A2B"
  ink: "#2B2620"
  ink-soft: "#6B6255"
  neutral: "#FBF8F1"
  paper: "#FBF8F1"
  paper-sunk: "#F3EEE2"
  rule: "#D8CFBC"
  yarn: "#8C3A2B"
  yarn-soft: "#B9705F"
  good: "#3E6B4A"
  warn: "#8E6110"

typography:
  display:
    fontFamily: "Iowan Old Style, Palatino Linotype, Palatino, Georgia, serif"
    fontSize: 1.7rem
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Iowan Old Style, Palatino Linotype, Palatino, Georgia, serif"
    fontSize: 1.125rem
    fontWeight: 400
    lineHeight: 1.6
  ui:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: 1rem
    fontWeight: 600
    lineHeight: 1.5
  data:
    fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: 1.25rem
    fontWeight: 600
    lineHeight: 1.3
  mono:
    fontFamily: "ui-monospace, SF Mono, Menlo, Consolas, monospace"
    fontSize: 1.0625rem
    fontWeight: 400
    lineHeight: 1.55

rounded:
  sm: "4px"
  md: "10px"

spacing:
  sm: "8px"
  md: "16px"
  lg: "24px"

components:
  paste-box:
    backgroundColor: "#FFFFFF"
    textColor: "{colors.ink}"
    typography: "{typography.mono}"
    rounded: "{rounded.md}"
    padding: 16px
    height: 152px
  button-primary:
    backgroundColor: "{colors.yarn}"
    textColor: "#FFFFFF"
    typography: "{typography.ui}"
    rounded: "{rounded.md}"
    height: 58px
    padding: 16px
  button-secondary:
    backgroundColor: "{colors.paper-sunk}"
    textColor: "{colors.yarn}"
    typography: "{typography.ui}"
    rounded: "{rounded.md}"
    height: 48px
  verdict-banner:
    backgroundColor: "{colors.paper-sunk}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: 18px
  count-row:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.data}"
    padding: 12px
  count-row-matches:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.good}"
    typography: "{typography.data}"
    padding: 12px
  count-row-unsure:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.warn}"
    typography: "{typography.data}"
    padding: 12px
  meta-label:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink-soft}"
    typography: "{typography.ui}"
  render-frame:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.rule}"
    rounded: "{rounded.md}"
    padding: 16px
---

## Overview

StitchCheck checks crochet patterns and draws the resulting fabric. Its only user, Emma, is a competent crocheter who is not tech-savvy and works on a phone.

The visual reference is a **printed craft book**, not a web app: warm paper, one ink colour, one yarn accent, graphed cells for the render, tabular figures for the counts. The render is the illustration on the page and should read that way.

The governing constraint is that **this app's main output is an error message**. Everything here is arranged so a row that does not add up can be understood at a glance, in plain words, without knowing any of the system's vocabulary.

## Colors

- **Paper (#FBF8F1):** the page. Warm off-white, deliberately not white, so cells and rules can sit on it without boxes.
- **Paper sunk (#F3EEE2):** secondary surfaces — verdict banner, grouped rows, dialect strip. Depth by tone, not shadow.
- **Ink (#2B2620):** all primary text. Near-black with a brown cast so it belongs with the paper.
- **Ink soft (#6B6255):** row labels, captions, secondary notes. Never used for anything load-bearing.
- **Rule (#D8CFBC):** hairlines in tables and around the render.
- **Yarn (#8C3A2B):** the sole interaction colour. Primary button and focus. Nothing decorative uses it.
- **Good (#3E6B4A):** the "Matches" state only.
- **Warn (#8E6110):** the "Not sure" state only, including the jagged render edge.

The palette deliberately avoids the current AI default — no cream-plus-terracotta hero, no acid accent on near-black, no SaaS card kit.

## Typography

Two families, clearly distinct in role:

- **Serif** carries voice: headings, body, the verdict sentence. Warm, book-like, reads comfortably at 18px on a phone.
- **System sans** carries interface and data: labels, buttons, table headers, stitch counts. Tabular numerals so a column of counts lines up and can be scanned vertically.
- **Mono** appears exactly once — the paste box — because that is the one place where character-level fidelity matters (it is her text, reproduced).

No third display face. No ALL-CAPS labels. No tracked-out eyebrows.

## Layout

Single column, max 34rem, generous side margins. Order is fixed and deliberate:

1. Paste box
2. Dialect strip (states the read, offers the switch)
3. One primary button
4. Verdict sentence
5. Counts, one row per line
6. Render

Counts come before the render because the counts are the product. The render confirms them.

**One primary action per screen.** GOV.UK's rule, and it matters more here than usual: a user who does not know what to do next will not scroll to find out.

## Elevation & Depth

Almost none. Separation comes from tone (paper vs paper-sunk) and hairlines. No drop shadows, no glassmorphism. The render sits in a ruled frame like a chart in a book.

## Shapes

8–10px radii on inputs and buttons, 4px on inline tags. Nothing more rounded. Cells in the render are square by definition — they are stitches, and a stitch is a box.

## Components

`button-primary` is the only high-emphasis control and appears once. `button-secondary` covers the dialect switch. `verdict-banner` states the overall result in one sentence and never repeats the diagnostics below it.

## Do's and Don'ts

**Do**
- Write the row number and the problem in the same sentence.
- Use "Matches", "Worked out", "Not sure" — never the internal confidence terms.
- Keep the paste box's contents on screen when showing an error.
- Target 48px minimum for anything tappable.
- Say what a button does: "Check my pattern", "Row done".

**Don't**
- Show an error code (CR001 and friends) to Emma. Ever.
- Use the words: dialect, parse, token, AST, computed, anchor, confidence, unverifiable.
- Punish formatting — smart quotes, mixed case, `Rnd` vs `Row`, `*` vs `×`, line wraps mid-row.
- Put the render before the counts.
- Add a second primary button.
- Use emoji as icons.
