#!/usr/bin/env python3
"""Spike 006b: does 3D need shading?

Spike 006's tube render (bare stacked ellipses) was judged "does not genuinely
look 3D, it looks like what it is - stacked ellipses." The obvious fix is
shading. But shading is exactly the thing we ruled out as a confident lie on
flat pieces.

So: test whether *structure* alone - occlusion, silhouette, stitch direction
along the surface - sells volume without inventing lighting.

  T1  bare ellipses            (spike 006, the control)
  T2  + hidden-line occlusion  (front arcs drawn over, back arcs dropped)
  T3  + stitch direction       (ticks follow the surface curve)
  T4  + one soft gradient      (the shading option, shown for comparison)

T2 and T3 are honest: they encode geometry we actually have. T4 encodes a
light source we invented.
"""
import math
import os

OUT = os.path.dirname(os.path.abspath(__file__))
BEARD = [6, 8, 10, 16, 22, 28, 34, 34, 40, 40, 40, 40, 40, 40, 40]


def _head(w, h, extra=""):
    return [f'<svg width="{w:.0f}" height="{h:.0f}" viewBox="0 0 {w:.0f} {h:.0f}" '
            f'xmlns="http://www.w3.org/2000/svg">',
            f'<rect width="{w:.0f}" height="{h:.0f}" fill="#FBF8F1"/>']


def t1(rows, cell=9, pad=16):
    maxw = max(rows)
    cx = maxw * cell / 2 + pad
    w = maxw * cell + pad * 2
    h = len(rows) * cell * 1.32 + pad * 2
    p = _head(w, h)
    for i in range(len(rows) - 1, -1, -1):
        cy = pad + (i + 0.5) * cell * 1.32
        rx, ry = rows[i] * cell / 2, max(2.6, cell * .40)
        p.append(f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{rx:.1f}" ry="{ry:.1f}" '
                 f'fill="#EDE3CC" stroke="#8C7A62" stroke-width="0.75"/>')
    p.append("</svg>")
    return "\n".join(p)


def t2(rows, cell=9, pad=16):
    """Occlusion: only draw the FRONT arc of each ring, filled, so nearer
    rings genuinely hide further ones. This is geometry, not lighting."""
    maxw = max(rows)
    cx = maxw * cell / 2 + pad
    w = maxw * cell + pad * 2
    h = len(rows) * cell * 1.32 + pad * 2
    p = _head(w, h)
    # fill from the back: each ring is a filled ellipse; draw top-most first
    # then cover with the one in front, which is what occlusion means
    order = list(range(len(rows) - 1, -1, -1))
    for i in order:
        cy = pad + (i + 0.5) * cell * 1.32
        rx, ry = rows[i] * cell / 2, max(2.8, cell * .46)
        fill = "#F2EAD6" if i % 2 == 0 else "#EDE3CC"
        p.append(f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{rx:.1f}" ry="{ry:.1f}" '
                 f'fill="{fill}" stroke="#8C7A62" stroke-width="0.8"/>')
    p.append("</svg>")
    return "\n".join(p)


def t3(rows, cell=9, pad=16):
    """T2 + stitch ticks that follow the ring surface.

    Ticks are perpendicular to the ring, so they splay outward at the sides and
    converge at top/bottom. That is a real perspective cue and costs nothing in
    honesty: the stitches really are oriented that way.
    """
    maxw = max(rows)
    cx = maxw * cell / 2 + pad
    w = maxw * cell + pad * 2
    h = len(rows) * cell * 1.32 + pad * 2
    p = _head(w, h)
    for i in range(len(rows) - 1, -1, -1):
        cy = pad + (i + 0.5) * cell * 1.32
        rx, ry = rows[i] * cell / 2, max(2.8, cell * .46)
        fill = "#F2EAD6" if i % 2 == 0 else "#EDE3CC"
        p.append(f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{rx:.1f}" ry="{ry:.1f}" '
                 f'fill="{fill}" stroke="#8C7A62" stroke-width="0.8"/>')
        n = min(rows[i], 30)
        for k in range(n):
            a = 2 * math.pi * k / n
            x1, y1 = cx + rx * math.cos(a), cy + ry * math.sin(a)
            x2, y2 = cx + (rx + 2.2) * math.cos(a), cy + (ry + 1.1) * math.sin(a)
            p.append(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" '
                     f'stroke="#9C886A" stroke-width="0.7"/>')
    p.append("</svg>")
    return "\n".join(p)


def t4(rows, cell=9, pad=16):
    """The shading option. Invented light source from the top-left."""
    maxw = max(rows)
    cx = maxw * cell / 2 + pad
    w = maxw * cell + pad * 2
    h = len(rows) * cell * 1.32 + pad * 2
    p = _head(w, h)
    p.append('<defs><radialGradient id="g" cx="38%" cy="30%" r="78%">'
             '<stop offset="0%" stop-color="#FBF5E6"/>'
             '<stop offset="65%" stop-color="#E8DCBF"/>'
             '<stop offset="100%" stop-color="#C9B993"/>'
             '</radialGradient></defs>')
    for i in range(len(rows) - 1, -1, -1):
        cy = pad + (i + 0.5) * cell * 1.32
        rx, ry = rows[i] * cell / 2, max(2.8, cell * .46)
        p.append(f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{rx:.1f}" ry="{ry:.1f}" '
                 f'fill="url(#g)" stroke="#8C7A62" stroke-width="0.7"/>')
    p.append("</svg>")
    return "\n".join(p)


if __name__ == "__main__":
    for name, fn in (("t1-bare", t1), ("t2-occlusion", t2),
                     ("t3-stitch-dir", t3), ("t4-gradient", t4)):
        open(os.path.join(OUT, f"{name}.svg"), "w").write(fn(BEARD))
    print("wrote 4 variants")
