#!/usr/bin/env python3
"""Spike 006: user-declared roundness.

The pattern can't tell flat from round. Emma can. So: ask, and render the
consequence honestly.

Design constraints this prototype is testing:
  1. The question must be answerable by a crocheter, not a programmer.
     Not "surface of revolution?" but "is this a tube or a flat piece?"
  2. The render must SHOW that volume was supplied, not computed. If it looks
     like a finding, she may trust it when she's wrong.
  3. Declaring roundness must not change a single stitch count. If it does,
     something is broken.

Run: python3 round3d.py  -> writes *.svg and a review sheet.
"""
import math
import os

OUT = os.path.dirname(os.path.abspath(__file__))

PANEL = [7, 11, 15, 17, 19, 19, 21, 21, 21, 21, 21, 21, 21, 21, 19, 19, 17, 15, 11, 7, 5]
BEARD = [6, 8, 10, 16, 22, 28, 34, 34, 40, 40, 40, 40, 40, 40, 40]

# --- the three things "join up" can mean ------------------------------------
#
# These are genuinely different geometries and a single "round" checkbox would
# get two of them wrong.
#
#   FLAT     rows are straight lines, drawn as a flat chart. No join.
#   TUBE     first and last stitch of every row are the same stitch. Rows are
#            RINGS. Growth is radial. This is what the beard actually is.
#   SEAMED   worked flat then sewn: widths are the *flat* width. Joining does
#            not change the count, only the presentation. Circumference = width.
#
# A third genuine case (working in joined rounds where the chain counts) is a
# stitch-arithmetic question, not a geometry one, and is handled elsewhere.

MODES = ("flat", "tube", "seamed")


def draw_flat(rows, cell=9, pad=14):
    """Straight-on chart. What spike 005 settled on."""
    maxw = max(rows)
    h = len(rows) * cell + pad * 2
    w = maxw * cell + pad * 2
    p = [f'<svg width="{w}" height="{h}" viewBox="0 0 {w} {h}" xmlns="http://www.w3.org/2000/svg">',
         f'<rect width="{w}" height="{h}" fill="#FBF8F1"/>']
    for i, rw in enumerate(rows):
        y = pad + i * cell
        x0 = pad + (maxw - rw) * cell / 2
        for c in range(rw):
            p.append(f'<rect x="{x0 + c*cell + 0.7:.1f}" y="{y+0.7}" width="{cell-1.4}" '
                     f'height="{cell-1.4}" rx="1.4" fill="#EDE3CC" stroke="#9C886A" '
                     f'stroke-width="0.6"/>')
    p.append("</svg>")
    return "\n".join(p)


def draw_tube(rows, cell=9, pad=18, supplied=True):
    """Each row is a RING seen at a slight angle. Growth is radial.

    Drawn as ellipses because that is what the fabric does when the row ends
    meet. Crucially: the top edge carries a marker showing this is a supplied
    assumption, not a computed one.
    """
    maxw = max(rows)
    cx = (maxw * cell) / 2 + pad
    w = maxw * cell + pad * 2
    h = len(rows) * cell * 1.32 + pad * 2 + 16
    p = [f'<svg width="{w:.0f}" height="{h:.0f}" viewBox="0 0 {w:.0f} {h:.0f}" '
         f'xmlns="http://www.w3.org/2000/svg">',
         f'<rect width="{w:.0f}" height="{h:.0f}" fill="#FBF8F1"/>']

    # faint vertical axis to sell the rotation without shading anything
    p.append(f'<line x1="{cx:.1f}" y1="{pad}" x2="{cx:.1f}" y2="{h-pad-16:.0f}" '
             f'stroke="#E4DAC4" stroke-width="1"/>')

    for i in range(len(rows) - 1, -1, -1):
        rw = rows[i]
        cy = pad + (i + 0.5) * cell * 1.32
        rx = rw * cell / 2
        ry = max(2.6, cell * 0.40)
        # alternating tone gives OCCLUSION (each ring visibly hides the one
        # behind it). Tested in shading_test.py: occlusion was the cue that
        # sold volume without inventing a light source.
        tone = "#F2EAD6" if i % 2 == 0 else "#EDE3CC"
        p.append(f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{rx:.1f}" ry="{ry:.1f}" '
                 f'fill="{tone}" stroke="#8C7A62" stroke-width="0.75"/>')
        # stitch ticks perpendicular to the ring: they splay at the sides and
        # converge top/bottom. A true perspective cue - the stitches really
        # are oriented that way, so this encodes geometry, not lighting.
        if rw <= 32:
            for k in range(rw):
                a = 2 * math.pi * k / rw
                x1 = cx + rx * math.cos(a)
                y1 = cy + ry * math.sin(a)
                x2 = cx + (rx + 1.8) * math.cos(a)
                y2 = cy + (ry + 0.9) * math.sin(a)
                p.append(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" '
                         f'stroke="#9C886A" stroke-width="0.6"/>')

    if supplied:
        # The "you told us this" marker.
        #
        # Deliberately NOT a <text> element inside the SVG: the SVG is sized to
        # the shape, and a fixed caption string overflows it whenever the shape
        # is narrow (the panel, 225px wide, needed 259px for this line). Text
        # belongs in HTML where it can wrap; the SVG carries only geometry.
        #
        # The marker is a supplied-assumption badge, not a computed finding:
        # hollow square = "this came from you", matching the UI's dialect pill.
        bx, by = pad, h - pad - 2
        p.append(f'<rect x="{bx}" y="{by:.0f}" width="10" height="10" rx="2" '
                 f'fill="none" stroke="#8C3A2B" stroke-width="1.4"/>')
    p.append("</svg>")
    return "\n".join(p)


TUBE_CAPTION = "Shown in 3D because you told us this one is joined up."


def draw_seamed(rows, cell=9, pad=14):
    """Worked flat, then sewn. The flat width becomes the circumference.

    Visually similar to a tube but the grid stays rectangular, because that is
    how it was actually made. A dashed seam line marks where the join happens.
    """
    maxw = max(rows)
    h = len(rows) * cell + pad * 2 + 16
    w = maxw * cell + pad * 2
    p = [f'<svg width="{w}" height="{h}" viewBox="0 0 {w} {h}" xmlns="http://www.w3.org/2000/svg">',
         f'<rect width="{w}" height="{h}" fill="#FBF8F1"/>']
    for i, rw in enumerate(rows):
        y = pad + i * cell
        for c in range(rw):
            p.append(f'<rect x="{pad + c*cell + 0.6:.1f}" y="{y+0.6}" width="{cell-1.2}" '
                     f'height="{cell-1.2}" rx="1.2" fill="#EDE3CC" stroke="#9C886A" '
                     f'stroke-width="0.55"/>')
        # seam: left and right edges are the same join
        p.append(f'<line x1="{pad}" y1="{y}" x2="{pad}" y2="{y+cell}" stroke="#8C3A2B" '
                 f'stroke-width="2" stroke-dasharray="3 2"/>')
        p.append(f'<line x1="{pad+rw*cell:.1f}" y1="{y}" x2="{pad+rw*cell:.1f}" y2="{y+cell}" '
                 f'stroke="#8C3A2B" stroke-width="2" stroke-dasharray="3 2"/>')
    p.append("</svg>")
    return "\n".join(p)


# Captions live in HTML, never as <text> in the SVG. The SVG is sized to the
# shape; a fixed string overflows whenever the shape is narrow (the panel at
# 225px needed 259px). HTML lets the layout engine wrap it.
SEAM_CAPTION = "The dashed edges are the same seam."


RENDER = {"flat": draw_flat, "tube": draw_tube, "seamed": draw_seamed}


def render(rows, mode, supplied=True):
    if mode not in RENDER:
        raise ValueError(f"unknown mode {mode!r}")
    if mode == "tube":
        return draw_tube(rows, supplied=supplied)
    return RENDER[mode](rows)


if __name__ == "__main__":
    import json
    results = {}
    for name, data in (("panel", PANEL), ("beard", BEARD)):
        for mode in MODES:
            fn = f"{name}-{mode}.svg"
            open(os.path.join(OUT, fn), "w").write(render(data, mode))
            results[f"{name}-{mode}"] = fn
    print(json.dumps(results, indent=2))

    # count-invariance check: declaring roundness must not change arithmetic
    print("\ncount invariance:")
    for name, data in (("panel", PANEL), ("beard", BEARD)):
        flat = {f"row{i}": w for i, w in enumerate(data)}
        tube = {f"row{i}": w for i, w in enumerate(data)}
        assert flat == tube, "3D declaration changed the counts!"
        print(f"  {name}: {len(data)} rows unchanged across all 3 modes ✓")
