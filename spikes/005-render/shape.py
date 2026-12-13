#!/usr/bin/env python3
"""Prototype: turn per-row stitch counts into a shape.

The question this answers: given only row widths (which is all a pattern
really gives us), how much shape can we honestly draw?

Deliberately naive. No 3D, no shading, no attempt to infer curvature beyond
what the widths imply. If the output looks wrong, the limitation is real.
"""
import re
import sys

# --- parse just enough to get widths -----------------------------------------

OP = {
    # token: (consumes, produces)
    "sc": (1, 1), "dc": (1, 1), "hdc": (1, 1), "htr": (1, 1), "tr": (1, 1),
    "ss": (1, 0), "inc": (1, 2), "dec": (2, 1), "sc2tog": (2, 1),
    "dc2tog": (2, 1), "skip": (1, 0),
}


def parse_line(body):
    """Return (consumes, produces, declared) for one instruction body.

    Kept for reference. The shape renderer below works from *declared or
    carried widths* only, because that is all we actually need for a
    silhouette — and because a silhouette should not depend on the parser
    being correct about every stitch.
    """
    declared = None
    m = re.search(r"\((\d+)\s*sts?\)", body, re.I)
    if m:
        declared = int(m.group(1))
    return 0, 0, declared


def sections(pattern):
    """Split into labelled sections, return list of (name, [(label, declared, body)])."""
    out = []
    cur = None
    for raw in pattern.splitlines():
        line = raw.strip()
        if not line:
            continue
        head = re.match(r"^([A-Z][A-Za-z ]+(?:\(make \d+\))?):\s*$", line)
        if head:
            cur = (head.group(1), [])
            out.append(cur)
            continue
        m = re.match(r"^(?:Rows?|Rnds?)\s*(\d+)\s*-\s*(\d+):\s*(.*)$", line, re.I)
        if m and cur is not None:
            a, b = int(m.group(1)), int(m.group(2))
            for n in range(a, b + 1):
                cur[1].append((n, m.group(3)))
            continue
        m = re.match(r"^(?:Rows?|Rnds?)\s*(\d+):\s*(.*)$", line, re.I)
        if m and cur is not None:
            cur[1].append((int(m.group(1)), m.group(2)))
            continue
    return out


def widths_from(pattern):
    """Walk a section, threading width across rows. Returns [(n, width, src)]."""
    secs = sections(pattern)
    result = []
    for name, rows in secs:
        prev = 0
        for n, body in rows:
            # 'sc in each st' => width unchanged
            if re.search(r"in each st\b", body, re.I) and prev:
                result.append((name, n, prev, "carried"))
                continue
            m = re.search(r"\((\d+)\s*sts?\)", body, re.I)
            if m:
                w = int(m.group(1))
                result.append((name, n, w, "declared"))
                prev = w
                continue
            # magic ring
            m = re.search(r"work (\d+) sc into a MR", body, re.I)
            if m:
                w = int(m.group(1))
                result.append((name, n, w, "worked"))
                prev = w
                continue
            # chain start
            m = re.search(r"ch (\d+)", body, re.I)
            if m:
                w = int(m.group(1)) - 1
                result.append((name, n, w, "worked"))
                prev = w
                continue
            result.append((name, n, prev, "unknown"))
    return result


# --- render ------------------------------------------------------------------

def render_svg(rows, cell=13, pad=10):
    """Draw each row as a horizontal bar of cells, centred. Honest silhouette."""
    if not rows:
        return "<p>nothing to draw</p>"
    maxw = max(w for _, _, w, _ in rows)
    height = len(rows) * cell + pad * 2
    width = maxw * cell + pad * 2
    out = [f'<svg width="{width}" height="{height}" viewBox="0 0 {width} {height}" '
           f'xmlns="http://www.w3.org/2000/svg" role="img" '
           f'aria-label="Silhouette: row widths from {rows[0][2]} to {maxw} stitches">']
    out.append(f'<rect width="{width}" height="{height}" fill="#FBF8F1"/>')
    for i, (name, n, w, src) in enumerate(rows):
        y = pad + i * cell
        x = pad + (maxw - w) * cell / 2
        fill = "#E8DFCB" if src in ("declared", "carried") else "#F1E6CF"
        stroke = "#8C7A62" if src != "unknown" else "#8E6110"
        out.append(f'<rect x="{x:.1f}" y="{y}" width="{w*cell}" height="{cell-1}" '
                   f'fill="{fill}" stroke="{stroke}" stroke-width="0.8"/>')
        # only every cell boundary on the widest few rows, to avoid mush
    out.append("</svg>")
    return "\n".join(out)


if __name__ == "__main__":
    src = open("/home/edd/clawd/projects/stitchcheck/docs/sample-pattern-01.md").read()
    s = src.index("```\n", src.index("## Verbatim"))
    s = src.index("\n", s) + 1
    e = src.index("```", s)
    pattern = src[s:e]

    rows = widths_from(pattern)
    print(f"{'section':22} {'row':>4} {'width':>6}  source")
    print("-" * 46)
    for name, n, w, src in rows:
        print(f"{name:22} {n:>4} {w:>6}  {src}")

    # split into the two pieces and draw separately
    for target in ("Panels", "Beard"):
        sub = [(a, b, c, d) for a, b, c, d in rows if a.startswith(target)]
        if not sub:
            continue
        open(f"/home/edd/clawd/projects/stitchcheck/spikes/005-render/{target.lower()}.svg", "w").write(
            render_svg(sub))
        print(f"\nwrote {target.lower()}.svg  ({len(sub)} rows)")
