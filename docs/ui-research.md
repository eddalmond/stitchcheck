# StitchCheck — UI Research & Design Brief

**Purpose:** make the validator + visualiser usable by Emma, who is not tech-savvy, on a phone or tablet.
**Date:** 2026-12-13.

---

## Sources consulted

| Source | What it's good for | Weight |
|---|---|---|
| **Anthropic `frontend-design` skill** (github.com/anthropics/skills) | Aesthetic direction, anti-templated-default rules, writing-in-design principles | High for *voice and taste* |
| **Google Labs `DESIGN.md`** open spec (Apache-2.0, `google-labs-code/design.md`) | Machine-readable token format so the look survives future sessions | High for *durability* |
| **GOV.UK Design System** — button, error message, radios | Plain-English labels, error placement, one-action-per-page, never clear fields on error | **Highest for *this user*** |
| **NN/g — Usability for Older Adults** (123 participants, 3 rounds) | The empirical base for "not tech savvy": small text, small targets, unforgiving inputs, unreadable errors | **Highest for *this user*** |
| **WCAG 2.2 SC 2.5.8** | Legal minimum target size: 24×24 CSS px | Baseline only — too small here |

**Note on the Google thing:** what Google actually published is the **DESIGN.md spec** (Google Labs, draft open-sourced April 2026), not a front-end skills library. It's a token file format for telling coding agents what a design looks like. Worth adopting — it's how the visual decisions survive into future sessions instead of dying in a chat log.

---

## The core finding

NN/g is blunt about this, from 123 participants of 65+ across three rounds:

> "Digital products often fail this growing and wealthy demographic. Current interaction designs often feature illegible text, tiny targets, startling sounds, and other features that make the online world unfriendly to older users."

And the specific failure modes, which map almost exactly onto what a validator app is likely to get wrong:

1. **Small text and small targets.** "Readability has remained an issue for seniors throughout all our studies over the years."
2. **Inflexible, unforgiving interfaces.** Users "blame themselves" — *"I fat-fingered that one"* — but the blame belongs to design. Users were "punished for entering hyphens or parentheses" in phone numbers.
3. **Error messages nobody can read.** Problems reading errors "either because the wording was obscure or imprecise, or the message's placement on the screen was easily overlooked among a profusion of other design elements."
4. **Feeling excluded.** One participant: *"You look at things that are on the internet and it's skewed towards not my demographic."*

**StitchCheck is an app that produces error messages as its main output.** Point 3 is the whole product. If the error messages are obscure, the app fails for its only user.

### The 0.8% figure
NN/g measured that **usability declines ~0.8% per year between ages 25 and 60**. This isn't a binary "old people" problem — it's a slope, and designing for the far end is cheaper than designing twice.

---

## Translated into rules for StitchCheck

### Type & targets
- **Body text 18px minimum**, never below. Input box **18–20px** (iOS zooms below 16px and the page jumps).
- **Tap targets 48×48px minimum**, not the WCAG 24px floor. NN/g's finding is that the legal minimum is not usable by this demographic.
- **Line height ≥1.6** for the counts table so rows don't visually run together.
- One column. No two-pane. No hover-dependent anything.

### Errors — the main output
Following GOV.UK's error-message pattern and NN/g's finding on unreadability:

- **Say what's wrong and what to do, in that order.** "Row 3 works 19 stitches but only 15 are available. Check for a missing increase." Not "CR001."
- **Never show an error code to Emma.** Codes are for me and the tests. She gets plain language with the row number.
- **Never punish formatting.** Mixed case, smart quotes from Pinterest, `*` vs `×`, `Rnd` vs `Round`, curly apostrophes, line wraps mid-row — all accepted. NN/g explicitly calls out punishing hyphens/parentheses as a design failure.
- **Never wipe the paste box on error.** Keep her text, show the problem against it.
- **Errors next to the thing they're about**, with a red border connecting message to row — not collected in a banner she has to scroll back to.
- **Don't apologise, don't be vague.** GOV.UK's writing rules: errors don't apologise, they explain.

### Language
- **Sentence case everywhere.** No ALL-CAPS labels (also an Anthropic anti-tell).
- **Buttons say what happens:** "Check my pattern", not "Submit". The button name matches the outcome — if it says "Check", the result says "Checked".
- **Name things by what she sees,** not by how it's built. "Stitch count", not "computed width". "UK or US terms", not "dialect".
- **No jargon in the UI.** Words that must not appear: dialect, parse, token, AST, computed, anchor, unverifiable, confidence.

### The trust markers, restated for a human
The three-state confidence model is right, but the labels were mine, not hers.

| Internal | What she sees |
|---|---|
| `confirmed` | **Matches** — the pattern said 21, it is 21 |
| `computed` | **Worked out** — the pattern didn't say, we counted it |
| `uncertain` | **Not sure** — something earlier didn't add up, so don't trust this one |

"Not sure" is a complete sentence. It's honest, it's short, and it doesn't require her to learn a system.

### The one thing she must be able to do
Paste text → tap one button → read a number per row. **Three actions, no accounts, no settings she has to find.** Everything else is progressive disclosure.

### Anti-patterns to refuse (from Anthropic's skill)
- Cream background + serif display + terracotta accent — the current AI-default look, and it would make this feel like every other generated page
- Emoji as icons
- A tracked-out ALL-CAPS eyebrow label above every heading
- Numbered markers (01/02/03) — this content is not a sequence
- Hero sections, testimonials, invented statistics
- Anything that reads as a SaaS dashboard

**Aesthetic direction:** it should look like a **craft reference**, not a software product. Think pattern book, graph paper, dressmaker's carbon, printed chart. Warm neutral paper, one ink colour, one yarn accent. Numbers in tabular figures. Generous margins. The render is the illustration on the page.

---

## Two things I'd get wrong without asking

1. **Does she want to see the render and the counts at the same time, or one at a time?** On a phone both at once means neither is legible. Tabs are the safe answer but add a concept to learn.
2. **What does she do when a row is wrong — fix the pattern, or just work around it?** Determines whether errors need an action ("show me the row") or are purely informational.

---

## Test plan (the part that matters)

Rules above are borrowed; they need checking against the actual user.

1. **The five-second test.** Hand her the phone with a pattern pasted and verified. Ask: *"What does this tell you?"* If she can't answer in five seconds, the layout is wrong regardless of what the rules say.
2. **The unassisted paste.** Watch her get a pattern from Pinterest into the box without help. This is the highest-risk step and I have no evidence about it.
3. **The error test.** Deliberately break a pattern. Ask *"what's wrong with row 3?"* If she can't answer from the message alone, rewrite the message.
4. **The trust test.** Ask what "Not sure" means on a row. If the word doesn't land, change the word — not the explanation.
