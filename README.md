# StitchCheck

A web page that checks whether a crochet pattern you found online actually adds up — before you spend an evening on it.

Most free patterns never tell you how many stitches you should have on each row. StitchCheck works it out.

Paste in a pattern from Pinterest or a blog and get a running stitch count for every row - the number you'd otherwise be counting by hand and writing in the margin. Where a row doesn't reconcile, it says so. Where it can't be sure, it says that too. Feed it a pattern in standard notation; it parses the stitches, checks the arithmetic row by row, and shows a visual preview.

Think of it as `lean` for fibre-craft patterns — except honest about the fact that arithmetic can't tell whether the thing will fit.

## What it actually does

Crochet notation is closer to a formal language than it looks. Each stitch consumes and produces a known number of stitches:

| Stitch | Consumes | Produces |
|---|---|---|
| `k`, `p` | 1 | 1 |
| `k2tog`, `ssk` | 2 | 1 |
| `yo` | 0 | 1 |
| `kfb` | 1 | 2 |

A row is valid when the stitches it works exactly match the stitches available from the row below. That's a fold over the row, and it's checkable.

**It catches:** miscounted rows, typos in stitch names, unbalanced repeats, rows that quietly gain or lose stitches.

**It does not catch:** whether the finished object fits. Gauge, yarn choice, and body measurements are outside the formal system. A pattern can be arithmetically perfect and still knit up 15cm too small.

## Status

Early. See [PLAN.md](PLAN.md) for the current plan — which is explicitly disposable.

Phase 0 is blocking: we need real patterns from a real knitter before the parser design is anything other than guesswork.

## Prior art

- **Purl** — [arXiv 1606.08708](https://arxiv.org/abs/1606.08708), "Domain Specific Language for Modular Knitting Pattern Definitions". A pattern compiler with AST, verification and HTML output. Our verifier design follows its `rowState` model.
- **`@knitting-tools/core`** (npm) — knitting pattern engine.
- **`knitting_parse`** (crates.io) — Rust knitting pattern parser.
- **Craft Yarn Council** — the standard chart symbol set, free at yarnstandards.com.

## Scope

v1 is **UK written notation, worked in rows**. US terms and amigurumi/rounds are deliberately out of scope — `dc` means double crochet in UK but single crochet in US, and that collision is a correctness problem, not a display preference.

## Tested against real published patterns

The parser was originally fitted to a single sample. It now runs against four
unmodified patterns pulled from the open web — a lace angel, an amigurumi
dragon, a multi-size hat, and the original sample — covering rows, joined
rounds, continuous spirals, repeat groups, chain spaces, multi-size counts and
multi-piece assembly.

Current coverage: **146 of 154 rows verified (95%)**. The remaining eight are
reported as "as printed" or "not sure" rather than guessed. See
`docs/real-patterns.md` for every defect the exercise exposed.

Run `node app/test-golden.js` before and after any parser change.

## Where it runs

Live on the homelab: **http://192.168.4.42:8100**

- Static files only — `index.html`, `core.js`, `render.js` in `/home/edd/stitchcheck`
- systemd unit `stitchcheck.service`, user `edd`, `Restart=always`, enabled at boot
- Serves via `python3 -m http.server` (no backend, no network calls from the page)
- Homer tile: "StitchCheck - Check a Crochet Pattern"
- Redeploy: `scp app/{index.html,core.js,render.js} edd@192.168.4.42:~/stitchcheck/`
- Verify live: `node deploy/verify-live.js` (loads the real URL, types a pattern,
  reads back the verdict — a 200 on index.html proves nothing)
