/**
 * stitchcheck-render.js — the visualiser, standalone, no build step.
 *
 * Takes per-row stitch widths and draws them. Three modes:
 *   flat   — a chart. One cell per stitch. What we always trust.
 *   round  — rows are rings; radial growth. Occlusion + stitch direction only.
 *   seamed — flat grid, dashed same-seam edges.
 *
 * Design law, learned the expensive way across spikes 005 and 006:
 *   1. Never imply volume we weren't told. No gradients, no light source.
 *   2. Captions are HTML. An SVG sized to its geometry cannot hold text.
 *   3. Widths never change between modes. Geometry is presentation only.
 */
(function (global) {
  'use strict';

  var PALETTE = {
    paper:    '#FBF8F1',
    cell:     '#EFE4CB',
    cellAlt:  '#E7DABD',
    cellDim:  '#F4EDDD',
    edge:     '#A8906B',
    edgeSoft: '#C4B096',
    seam:     '#8C3A2B',
    warn:     '#8E6110'
  };

  /* ---------------------------------------------------------------- helpers */

  function svgOpen(w, h, label) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h +
      '" width="' + w + '" height="' + h + '" role="img" aria-label="' +
      esc(label) + '" preserveAspectRatio="xMidYMid meet">';
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function round(n) { return Math.round(n * 100) / 100; }

  /* ------------------------------------------------------------------ flat */

  function drawFlat(rows, opt) {
    var cell = opt.cell || 10;
    var pad = opt.pad || 12;
    var maxw = Math.max.apply(null, rows);
    var w = maxw * cell + pad * 2;
    var h = rows.length * cell + pad * 2;
    var out = [svgOpen(w, h, 'Stitch chart, ' + rows.length + ' rows, widest ' + maxw + ' stitches')];
    out.push('<rect width="' + w + '" height="' + h + '" fill="' + PALETTE.paper + '"/>');

    rows.forEach(function (rw, i) {
      var y = pad + i * cell;
      var x0 = pad + (maxw - rw) * cell / 2;
      for (var c = 0; c < rw; c++) {
        out.push('<rect x="' + round(x0 + c * cell + 0.7) + '" y="' + round(y + 0.7) +
          '" width="' + round(cell - 1.4) + '" height="' + round(cell - 1.4) +
          '" rx="1.6" fill="' + PALETTE.cell + '" stroke="' + PALETTE.edgeSoft +
          '" stroke-width="0.65"/>');
      }
    });
    out.push('</svg>');
    return out.join('');
  }

  /* ----------------------------------------------------------------- round */

  function drawRound(rows, opt) {
    var cell = opt.cell || 10;
    var pad = opt.pad || 16;
    var squash = 1.34;                       // vertical spacing per ring
    var maxw = Math.max.apply(null, rows);
    var cx = maxw * cell / 2 + pad;
    var w = maxw * cell + pad * 2;
    var h = rows.length * cell * squash + pad * 2;
    var out = [svgOpen(w, h, 'Round pieces shown as stacked rings, widest ' + maxw + ' stitches')];
    out.push('<rect width="' + w + '" height="' + h + '" fill="' + PALETTE.paper + '"/>');

    // A single hairline axis. Construction line, not lighting.
    out.push('<line x1="' + round(cx) + '" y1="' + pad + '" x2="' + round(cx) +
      '" y2="' + round(h - pad) + '" stroke="#E6DCC6" stroke-width="1"/>');

    function ringY(i) { return pad + (i + 0.5) * cell * squash; }
    function ringRX(i) { return rows[i] * cell / 2; }
    function ringRY(i) { return Math.max(2.8, cell * 0.45); }

    // --- 1. the WALLS: each ring connects to the next, so the object is a
    // continuous solid rather than a stack of separate hoops. Drawn as a
    // quad between consecutive rings. This is the cue both reviews said was
    // missing, and it is pure geometry - no invented light.
    for (var i = 0; i < rows.length - 1; i++) {
      var y0 = ringY(i), rx0 = ringRX(i);
      var y1 = ringY(i + 1), rx1 = ringRX(i + 1);
      var wallTone = (i % 2 === 0) ? PALETTE.cell : PALETTE.cellAlt;
      var d = 'M' + round(cx - rx0) + ' ' + round(y0) +
              ' C' + round(cx - rx0) + ' ' + round(y0 + (y1 - y0) * .55) + ',' +
                     round(cx - rx1) + ' ' + round(y1 - (y1 - y0) * .55) + ',' +
                     round(cx - rx1) + ' ' + round(y1) +
              ' L' + round(cx + rx1) + ' ' + round(y1) +
              ' C' + round(cx + rx1) + ' ' + round(y1 - (y1 - y0) * .55) + ',' +
                     round(cx + rx0) + ' ' + round(y0 + (y1 - y0) * .55) + ',' +
                     round(cx + rx0) + ' ' + round(y0) +
              ' Z';
      out.push('<path d="' + d + '" fill="' + wallTone + '" stroke="none"/>');
    }

    // --- 2. the RINGS, back to front, so each genuinely occludes the last.
    for (var j = rows.length - 1; j >= 0; j--) {
      var rw = rows[j];
      var cy = ringY(j);
      var rx = ringRX(j);
      var ry = ringRY(j);
      var tone = (j % 2 === 0) ? PALETTE.cell : PALETTE.cellAlt;

      out.push('<ellipse cx="' + round(cx) + '" cy="' + round(cy) + '" rx="' + round(rx) +
        '" ry="' + round(ry) + '" fill="' + tone + '" stroke="' + PALETTE.edge +
        '" stroke-width="0.85"/>');

      // Stitch ticks perpendicular to the ring: they splay at the sides and
      // converge top and bottom. True perspective, since the stitches really
      // are oriented that way.
      var ticks = Math.min(rw, 34);
      if (ticks > 1) {
        for (var k = 0; k < ticks; k++) {
          var a = 2 * Math.PI * k / ticks;
          if (Math.sin(a) < -0.15) continue;      // front-facing only
          var x1 = cx + rx * Math.cos(a);
          var y1b = cy + ry * Math.sin(a);
          var x2 = cx + (rx + 1.9) * Math.cos(a);
          var y2 = cy + (ry + 1.0) * Math.sin(a);
          out.push('<line x1="' + round(x1) + '" y1="' + round(y1b) + '" x2="' + round(x2) +
            '" y2="' + round(y2) + '" stroke="' + PALETTE.edgeSoft + '" stroke-width="0.6"/>');
        }
      }
    }

    // --- 3. a contour on the outer silhouette. Describes the edge of the
    // object, which is a fact, not a highlight.
    var left = [], right = [];
    for (var m = 0; m < rows.length; m++) {
      left.push([cx - ringRX(m), ringY(m)]);
      right.push([cx + ringRX(m), ringY(m)]);
    }
    function smooth(pts) {
      if (!pts.length) return '';
      var d = 'M' + round(pts[0][0]) + ' ' + round(pts[0][1]);
      for (var n = 1; n < pts.length; n++) {
        var p0 = pts[n - 1], p1 = pts[n];
        var my = (p0[1] + p1[1]) / 2;
        d += ' C' + round(p0[0]) + ' ' + round(my) + ',' + round(p1[0]) + ' ' + round(my) +
             ',' + round(p1[0]) + ' ' + round(p1[1]);
      }
      return d;
    }
    out.push('<path d="' + smooth(left) + '" fill="none" stroke="' + PALETTE.edge +
      '" stroke-width="1.7" stroke-linecap="round"/>');
    out.push('<path d="' + smooth(right) + '" fill="none" stroke="' + PALETTE.edge +
      '" stroke-width="1.7" stroke-linecap="round"/>');

    out.push('</svg>');
    return out.join('');
  }

  /* ---------------------------------------------------------------- seamed */

  function drawSeamed(rows, opt) {
    var cell = opt.cell || 10;
    var pad = opt.pad || 12;
    var maxw = Math.max.apply(null, rows);
    var w = maxw * cell + pad * 2;
    var h = rows.length * cell + pad * 2;
    var out = [svgOpen(w, h, 'Piece worked flat then joined, with a seam at each edge')];
    out.push('<rect width="' + w + '" height="' + h + '" fill="' + PALETTE.paper + '"/>');

    rows.forEach(function (rw, i) {
      var y = pad + i * cell;
      for (var c = 0; c < rw; c++) {
        out.push('<rect x="' + round(pad + c * cell + 0.6) + '" y="' + round(y + 0.6) +
          '" width="' + round(cell - 1.2) + '" height="' + round(cell - 1.2) +
          '" rx="1.4" fill="' + PALETTE.cell + '" stroke="' + PALETTE.edgeSoft +
          '" stroke-width="0.55"/>');
      }
      // Both edges are the same join, so both are marked the same way.
      out.push('<line x1="' + pad + '" y1="' + round(y) + '" x2="' + pad + '" y2="' +
        round(y + cell) + '" stroke="' + PALETTE.seam + '" stroke-width="2" stroke-dasharray="3 2"/>');
      out.push('<line x1="' + round(pad + rw * cell) + '" y1="' + round(y) + '" x2="' +
        round(pad + rw * cell) + '" y2="' + round(y + cell) + '" stroke="' + PALETTE.seam +
        '" stroke-width="2" stroke-dasharray="3 2"/>');
    });
    out.push('</svg>');
    return out.join('');
  }

  /* -------------------------------------------------------------- confidence */

  /**
   * Overlay a jagged edge on rows whose count we aren't sure of.
   * Uncertainty is drawn, not described: a wobbling edge is visible at a
   * glance in a way a warning icon is not.
   */
  function jaggedOverlay(rows, unsureRows, opt) {
    if (!unsureRows || !unsureRows.length) return '';
    var cell = opt.cell || 10;
    var pad = opt.pad || 12;
    var maxw = Math.max.apply(null, rows);
    var w = maxw * cell + pad * 2;
    var h = rows.length * cell + pad * 2;
    var out = [svgOpen(w, h, 'Rows we could not verify, marked with a broken edge')];
    unsureRows.forEach(function (idx) {
      if (idx < 0 || idx >= rows.length) return;
      var rw = rows[idx];
      var y = pad + idx * cell;
      var x0 = pad + (maxw - rw) * cell / 2;
      var x1 = x0 + rw * cell;
      var d = 'M' + round(x0) + ' ' + round(y);
      for (var x = x0; x < x1; x += 4) {
        d += ' l2 -2.5 l2 5';
      }
      out.push('<path d="' + d + '" fill="none" stroke="' + PALETTE.warn + '" stroke-width="1.6"/>');
    });
    out.push('</svg>');
    return out.join('');
  }

  /* ------------------------------------------------------------------ api */

  var MODES = { flat: drawFlat, round: drawRound, seamed: drawSeamed };

  function render(rows, mode, opt) {
    opt = opt || {};
    if (!MODES[mode]) throw new Error('unknown mode: ' + mode);
    return MODES[mode](rows, opt);
  }

  var api = {
    render: render,
    modes: Object.keys(MODES),
    jagged: jaggedOverlay,
    PALETTE: PALETTE
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.StitchRender = api;
})(typeof window !== 'undefined' ? window : this);
