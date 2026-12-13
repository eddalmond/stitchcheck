#!/usr/bin/env python3
"""Spike 005b: how far can we go, honestly?

Question: the silhouette is exact for flat work but says almost nothing about
a 3D piece (the beard is a dome; the drawing is a staircase). How much better
can we do *without inventing information the pattern does not contain*?

Three candidate renderings of the SAME row widths:

  A. Silhouette      — row lengths only. Exact for flat panels. Useless for 3D.
  B. Silhouette +    — lengths plus stitch-cell boundaries, so the *grain*
     stitch grid       reads as fabric rather than as a bar chart.
  C. Implied solid   — treat rounds as cross-sections of a surface of
                       revolution. Correct for the beard (it IS round) and
                       WRONG for the panels (they are flat). This is the
                       trap: we cannot tell them apart from the text.

C exists to demonstrate the failure, not to ship.
"""
import math
import re

CELL = 12


# ---------------------------------------------------------------- geometry ---

def silhouette(rows, cell=CELL, pad=12):
    """A: one bar per row, centred. Widths are exact."""
    maxw = max(w for w in rows)
    h = len(rows) * cell + pad * 2
    w = maxw * cell + pad * 2
    parts = [f'<svg width="{w}" height="{h}" viewBox="0 0 {w} {h}" '
             f'xmlns="http://www.w3.org/2000/svg">',
             f'<rect width="{w}" height="{h}" fill="#FBF8F1"/>']
    for i, rw in enumerate(rows):
        y = pad + i * cell
        x = pad + (maxw - rw) * cell / 2
        parts.append(f'<rect x="{x:.1f}" y="{y}" width="{rw*cell}" height="{cell-1}" '
                     f'fill="#E8DFCB" stroke="#8C7A62" stroke-width="0.9"/>')
    parts.append("</svg>")
    return "\n".join(parts)


def grid(rows, cell=CELL, pad=12):
    """B: same silhouette, but every stitch is drawn as a cell.

    This is the difference between a chart of numbers and a drawing of
    fabric. Same data, much more legible as *crochet*.
    """
    maxw = max(rows)
    h = len(rows) * cell + pad * 2
    w = maxw * cell + pad * 2
    parts = [f'<svg width="{w}" height="{h}" viewBox="0 0 {w} {h}" '
             f'xmlns="http://www.w3.org/2000/svg">',
             f'<rect width="{w}" height="{h}" fill="#FBF8F1"/>']
    for i, rw in enumerate(rows):
        y = pad + i * cell
        x0 = pad + (maxw - rw) * cell / 2
        for c in range(rw):
            x = x0 + c * cell
            # alternate offset every other row to read as worked fabric
            parts.append(
                f'<rect x="{x + 0.8:.1f}" y="{y + 0.8}" width="{cell-1.6}" '
                f'height="{cell-1.6}" rx="1.6" fill="#EDE3CC" '
                f'stroke="#9C886A" stroke-width="0.65"/>')
    parts.append("</svg>")
    return "\n".join(parts)


def implied_solid(rows, cell=9, pad=14):
    """C: build a surface of revolution from the row widths.

    Use for ROUNDS only. Applied to a flat panel it invents a body that
    isn't there — which is exactly the point of drawing it.
    """
    maxw = max(rows)
    h = len(rows) * cell + pad * 2
    w = maxw * cell + pad * 2
    cx = w / 2
    parts = [f'<svg width="{w}" height="{h}" viewBox="0 0 {w} {h}" '
             f'xmlns="http://www.w3.org/2000/svg">',
             f'<rect width="{w}" height="{h}" fill="#FBF8F1"/>']
    # draw back-to-front: ellipses, lighter at the back
    for i in range(len(rows) - 1, -1, -1):
        rw = rows[i]
        cy = pad + (i + 0.5) * cell
        rx = rw * cell / 2
        ry = max(2.5, cell * 0.42)
        light = 0.06 + 0.55 * (i / max(1, len(rows) - 1))
        parts.append(
            f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{rx:.1f}" ry="{ry:.1f}" '
            f'fill="#E8DFCB" fill-opacity="{0.35 + 0.3*(1-light):.2f}" '
            f'stroke="#8C7A62" stroke-width="0.7"/>')
    # side walls connecting the widest silhouette
    parts.append("</svg>")
    return "\n".join(parts)


# -------------------------------------------------------------------- run ---

PANEL = [7, 11, 15, 17, 19, 19, 21, 21, 21, 21, 21, 21, 21, 21, 19, 19, 17, 15, 11, 7, 5]
BEARD = [6, 8, 10, 16, 22, 28, 34, 34, 40, 40, 40, 40, 40, 40, 40]

if __name__ == "__main__":
    import os
    out = os.path.dirname(os.path.abspath(__file__))
    for name, data in (("panel", PANEL), ("beard", BEARD)):
        open(f"{out}/{name}-a-silhouette.svg", "w").write(silhouette(data))
        open(f"{out}/{name}-b-grid.svg", "w").write(grid(data))
        open(f"{out}/{name}-c-solid.svg", "w").write(implied_solid(data))
    print("wrote 6 svgs")
    for name, data in (("PANEL", PANEL), ("BEARD", BEARD)):
        print(f"{name}: {len(data)} rows, {min(data)}..{max(data)} sts, "
              f"growth {(max(data)-min(data))}")
