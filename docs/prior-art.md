# Prior art notes

Working notes from the initial research pass, so nobody re-derives this.

## Purl (arXiv 1606.08708)

**Battell, Chelsea. "Domain Specific Language for Modular Knitting Pattern Definitions: Purl." McMaster University, 2016.**

A real compiler for knitting patterns. PDF at https://export.arxiv.org/pdf/1606.08708

### Why it matters to us

It independently arrived at the same architecture: **parse → build AST → verification pass → generate output.** And it treats stitch count as a checkable invariant, which is the whole premise of StitchCheck.

### Its element taxonomy — use this as the spec

The paper decomposes a pattern into these node types. This is battle-tested and we should not reinvent it:

1. Cast-On
2. Pick-Up
3. Row
4. Row Elements
5. Basic Stitches
6. Compound Stitch
7. Fixed Stitch Repeat
8. Undetermined Stitch Repeat
9. Bind-Off
10. Join
11. Pattern
12. Pattern Body
13. Row Repeats
14. Pattern Section

### Its row verification, verbatim

```js
var rowState = { initialWidth: State.width, workedSt: 0, stChange: 0 };
VerifyRowElemChildren(node, rowState);

if (rowState.workedSt != State.width) {
    var msg = rowState.workedSt + " sts worked over " + State.width + " sts.";
    AddMsg(MsgType.Verification, node, msg);
}
```

State update after a valid row:

```js
node.width = rowState.workedSt + rowState.stChange;
State.width = node.width;
if (node.rowType == RowType.Row) {
    // flip side RS <-> WS
}
State.rowIndex += 1;
```

Note the `initialWidth / workedSt / stChange` triple. That's the same model as our `initialWidth / worked / stChange`. Convergent design is a good sign.

### What Purl does NOT do

- No visual preview of the fabric (it generates HTML representations of the pattern text, not a stitch grid)
- No 2D shaping validation — it verifies row arithmetic, which is what we're also scoping to
- It's a language *definition*, not a product — no UI, no UAT loop

That last point is where StitchCheck differs: we're building a tool a knitter actually uses, with Emma as the acceptance test. The parsing problem is largely solved; the useful-product problem isn't.

### One detail worth stealing

Purl distinguishes **"Stitch Repeat"** (fixed count: `rep 3 times`) from **"Undetermined Stitch Repeat"** (`to end` / `to last 2 sts`). The second resolves against available width at verify time. We need exactly that — it's Task 13 in PLAN.md, and it's the trickiest verification case.

---

## @knitting-tools/core (npm)

- Version 2.0.2 at time of research
- "A knitting pattern engine for expanding rows, applying shaping, and compiling pattern DSL"
- Claims: parsing, shaping, row expansion, "apply physical shaping to stitch streams"

**Note the claim about shaping.** If that's real, it's doing more than we planned for v1 — physical shaping is the 2D problem we scoped out. Worth a proper evaluation in Spike 2.

### Spike 2 questions
- Does it parse real written notation, or its own DSL?
- Does it verify stitch counts, or only expand repeats?
- Is the shaping claim substantiated?
- Is it maintained? Check commit dates and issue count.
- Licence permissive enough to build on?

---

## knitting_parse (crates.io)

Rust. v0.2.1 / 0.3.2 seen. Syntax described as:
- all stitch names lowercase
- comma separates stitches
- parens group

Notable: **Socket.dev flagged it as "not a healthy version release"** — check reputation before depending on it. Useful as a design reference regardless; probably not as a dependency.

---

## Craft Yarn Council symbol set

https://www.yarnstandards.com — free downloads of the standard chart symbols.

Use these rather than inventing glyphs. Two reasons:
1. Knitters already recognise them; invented symbols add learning cost.
2. If this ever becomes a tool designers share patterns through, standard symbols are interoperable.

Check the licence terms for redistribution before bundling them into a shipped product.

---

## The crochet trap (do not forget this)

UK and US crochet terminology use the **same abbreviations for different stitches**:

| Term | UK means | US means |
|---|---|---|
| `dc` | double crochet | single crochet |
| `tr` | treble crochet | double crochet |
| `sc` | — (not standard) | single crochet |

A parser that guesses will silently produce wrong results for half its users. Any crochet support requires an explicit dialect flag *before* parsing. This is a large part of why crochet is out of scope for v1.
