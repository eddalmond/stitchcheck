/**
 * stitchcheck-core.js — parse a pasted crochet pattern into row widths.
 *
 * Scope is deliberately narrow, and every narrowing was forced by Emma's real
 * pattern rather than guessed at:
 *   - US and UK vocabulary, detected and overridable
 *   - rows and rounds
 *   - prose tolerated and skipped, never fatal
 *   - counts used when printed, computed when not, marked either way
 *
 * The output is a list of rows. Nothing here draws.
 */
(function (global) {
  'use strict';

  /* --------------------------------------------------------- vocabulary */

  // consumes = stitches taken from the row below, produces = stitches made.
  // US single crochet and UK double crochet are the same stitch: identical
  // arithmetic, different name. That is why a dialect mistake can never
  // corrupt a count.
  var OPS = {
    sc:       { consumes: 1, produces: 1, us: true,  uk: false, height: 1 },
    hdc:      { consumes: 1, produces: 1, us: true,  uk: false, height: 2 },
    dc:       { consumes: 1, produces: 1, us: true,  uk: true,  height: 2 },
    htr:      { consumes: 1, produces: 1, us: false, uk: true,  height: 2 },
    tr:       { consumes: 1, produces: 1, us: true,  uk: true,  height: 3 },
    dtr:      { consumes: 1, produces: 1, us: false, uk: true,  height: 4 },
    ss:       { consumes: 1, produces: 0, us: false, uk: true,  height: 0 },
    inc:      { consumes: 1, produces: 2, us: true,  uk: true,  height: 1 },
    dec:      { consumes: 2, produces: 1, us: true,  uk: true,  height: 1 },
    sc2tog:   { consumes: 2, produces: 1, us: true,  uk: false, height: 1 },
    dc2tog:   { consumes: 2, produces: 1, us: true,  uk: true,  height: 2 },
    skip:     { consumes: 1, produces: 0, us: true,  uk: true,  height: 0 }
  };

  var US_ONLY = ['sc', 'hdc', 'sc2tog', 'sl st'];
  var UK_ONLY = ['htr', 'dtr', 'ss'];

  // Language that is instruction but not arithmetic. Skipped, never fatal.
  var PROSE = [
    'tie off', 'fasten off', 'set aside', 'stuff lightly', 'weave in', 'weave ends',
    'place a stitch marker', 'continue to', 'make', 'repeat from', 'turn', 'join',
    'do not', 'dont', 'note', 'approx', 'you should have', 'cut yarn', 'leave a long tail'
  ];

  /* ----------------------------------------------------------- detection */

  function detectDialect(text) {
    var t = stripCounts(text).toLowerCase();
    var us = 0, uk = 0, usEvidence = [], ukEvidence = [];

    US_ONLY.forEach(function (tok) {
      var n = countToken(t, tok);
      if (n) { us += n; usEvidence.push(tok); }
    });
    UK_ONLY.forEach(function (tok) {
      var n = countToken(t, tok);
      if (n) { uk += n; ukEvidence.push(tok); }
    });

    var basis, dialect;
    if (us && uk)      { dialect = us >= uk ? 'US' : 'UK'; basis = 'mixed'; }
    else if (us)       { dialect = 'US'; basis = 'detected'; }
    else if (uk)       { dialect = 'UK'; basis = 'detected'; }
    else               { dialect = 'US'; basis = 'ambiguous'; }

    return {
      dialect: dialect,
      basis: basis,
      // An ambiguous read must never present itself as a finding. Counts are
      // safe either way, so we default to US and say out loud that we guessed.
      evidence: { us: usEvidence, uk: ukEvidence },
      scores: { us: us, uk: uk }
    };
  }

  function countToken(text, tok) {
    var re = new RegExp('\\b' + tok.replace(/ /g, '\\s+') + '\\b', 'g');
    var m = text.match(re);
    return m ? m.length : 0;
  }

  function stripCounts(text) {
    return text.replace(/\([^)]*\b(?:sts?|stitches)\b[^)]*\)/gi, ' ');
  }

  /* -------------------------------------------------------- turning chains */

  /**
   * Turning-chain arithmetic, per the Craft Yarn Council's own guidance:
   *
   *   "When working Row 3 and all following rows in single crochet, never
   *    count the turning ch-1 as a stitch."
   *   "Unless your pattern tells you otherwise, on all stitches taller than a
   *    single crochet, the turning chain is counted as the first stitch."
   *
   * So the rule is not "ch-1 doesn't count, ch-3 does". It is about the STITCH
   * HEIGHT relative to single crochet:
   *
   *   sc (US) / dc (UK)        height 1  -> turning chain NOT a stitch
   *   hdc, dc, htr, tr, ...    height 2+ -> turning chain IS a stitch
   *
   * Number of chains is 1 + height. The chain is the same length either way;
   * what changes is whether it does any work.
   */
  var TURNING_CHAIN = {
    0: { chains: 1, counts: false },  // slip stitch: no height to gain
    1: { chains: 1, counts: false },  // sc / dc(UK)
    2: { chains: 2, counts: true  },  // hdc / htr
    3: { chains: 3, counts: true  },  // dc(US) / tr(UK)
    4: { chains: 4, counts: true  }   // tr(US) / dtr(UK)
  };

  // Which token names a stitch at each height, per dialect. Needed because the
  // same letters mean different stitches either side of the Atlantic.
  var HEIGHT_NAMES = {
    US: { 0: ['sl st', 'slst'], 1: ['sc'], 2: ['hdc'], 3: ['dc'], 4: ['tr'] },
    UK: { 0: ['ss'],            1: ['dc'], 2: ['htr'], 3: ['tr'], 4: ['dtr'] }
  };

  /**
   * Find the turning chain at the start or end of a row body, and the tallest
   * stitch the row uses. Returns null when the row has no turning chain.
   */
  function findTurningChain(body, dialect) {
    var text = body.toLowerCase();

    // "ch 1, turn" / "ch 2 turn" / "ch 3, turn" — anywhere in the line.
    var m = text.match(/\bch\s*(\d+)\s*,?\s*turn\b|\bturn\s*,?\s*ch\s*(\d+)\b/);
    var declared = m ? +(m[1] || m[2]) : null;

    // Tallest stitch actually used in the row determines the convention.
    var tallest = 0;
    var named = null;
    Object.keys(HEIGHT_NAMES[dialect] || HEIGHT_NAMES.US).forEach(function (h) {
      (HEIGHT_NAMES[dialect] || HEIGHT_NAMES.US)[h].forEach(function (tok) {
        var re = new RegExp('\\b' + tok.replace(/ /g, '\\s*') + '\\b');
        if (re.test(text) && +h > tallest) { tallest = +h; named = tok; }
      });
    });

    if (declared == null && tallest === 0) return null;
    if (declared == null) return null;   // no explicit chain, nothing to judge

    var rule = TURNING_CHAIN[tallest] || { chains: Math.max(1, tallest), counts: tallest >= 2 };

    return {
      chains: declared,
      stitch: named,
      height: tallest,
      // The convention from the tallest stitch used...
      counts: rule.counts,
      // ...but whether it MATCHES the chain length the pattern wrote.
      expectedChains: rule.chains,
      consistent: declared === rule.chains ||
                  // a pattern that writes ch-3 for a height-1 stitch is
                  // unusual but not wrong; flag, don't fail
                  declared === rule.chains + 1
    };
  }

  function parseLines(text) {
    var out = [];
    text.split(/\r?\n/).forEach(function (raw, i) {
      var line = raw.replace(/[\u2018\u2019\u201C\u201D]/g, "'").trim();
      if (!line) return;

      // Section header: "Panels (make 2):" / "Beard:"
      var sec = line.match(/^([A-Za-z][A-Za-z0-9 ()]*?):\s*$/);
      if (sec) { out.push({ kind: 'section', name: sec[1].trim(), line: i + 1 }); return; }

      // Range: "Rows 8-14:" or "Rnds 10-15:"
      var range = line.match(/^(?:Rows?|Rnds?)\s*(\d+)\s*[-\u2013]\s*(\d+)\s*:\s*(.*)$/i);
      if (range) {
        var a = +range[1], b = +range[2];
        for (var n = a; n <= b; n++) {
          out.push({ kind: 'row', label: n, body: range[3], line: i + 1, fromRange: true });
        }
        return;
      }

      // Single row: "Row 3:" / "Rnd 3:"
      var one = line.match(/^(?:Rows?|Rnds?)\s*(\d+)\s*:\s*(.*)$/i);
      if (one) {
        out.push({ kind: 'row', label: +one[1], body: one[2], line: i + 1 });
        return;
      }

      out.push({ kind: 'prose', body: line, line: i + 1 });
    });
    return out;
  }

  function declaredCount(body) {
    var m = body.match(/\((\d+)\s*(?:sts?|stitches)\)/i);
    return m ? +m[1] : null;
  }

  /**
   * Work out how many stitches a row's body produces.
   * Returns { produces, consumes, understood, skipped } — understood:false
   * means we declined to guess, which the UI must show as "not sure".
   */
  function evaluate(body, widthIn, opts) {
    var dialect = (opts && opts.dialect) || 'US';
    var text = ' ' + body.toLowerCase().replace(/\([^)]*\)/g, ' ') + ' ';
    var skipped = [];
    var consumes = 0, produces = 0;
    var understood = true;

    // --- magic ring: "work 6 sc into a MR"  (checked before 'in each st')
    var mr = text.match(/work\s+(\d+)\s*(?:sc|dc)\s+(?:into|in)\s+(?:a\s+)?(?:mr|magic ring)/);
    if (mr) return { produces: +mr[1], consumes: 0, understood: true, skipped: skipped };

    // --- "sc in each st" / "dc across" : work the whole previous row.
    //
    // The rule, and it is subtler than it looks. Per the Craft Yarn Council,
    // for stitches taller than single crochet the turning chain counts as the
    // first stitch. That is why the FIRST row of dc is (chain - 2): the
    // skipped chains are already the first stitch of it.
    //
    // But from the second row onward the turning chain does not ADD a stitch -
    // it stands in for the first stitch of the row, and you work into the
    // row below from the second stitch. So a straight dc row is the same
    // width as the one beneath it.
    //
    // Treating "chain counts" as "+1 every row" makes a correct constant-width
    // dc pattern diverge by one stitch per row, which is exactly the false
    // positive this was meant to prevent.
    if (/in each st|sc across|dc across|across\b/.test(text)) {
      if (widthIn == null) return { produces: null, consumes: null, understood: false, skipped: skipped };
      return { produces: widthIn, consumes: widthIn, understood: true, skipped: skipped };
    }

    // --- chain start: "ch 31, dc in 3rd ch from hook" => 29, not 31.
    // The starting chain spends (N-1) stitches, and working into the Nth
    // chain means you skip N-1 of them. Off-by-one here poisons every later row.
    var chStart = text.match(/\bch\s+(\d+)\b/);
    if (chStart && /from hook|in each ch|into the (?:next )?ch|starting in/.test(text)) {
      var chains = +chStart[1];
      var skip = 1;
      var nth = text.match(/(\d+)(?:st|nd|rd|th)\s+ch/);
      if (nth) skip = +nth[1];
      else if (/in each ch/.test(text)) skip = 1;
      var made = chains - skip + 1;

      // For taller stitches the skipped chains become the first stitch, so the
      // row is one longer than the number of stitches physically worked.
      var tc = findTurningChain(body, dialect);
      if (tc && tc.counts && nth) made += 0;   // the skipped chains already counted
      return { produces: made, consumes: 0, understood: made > 0, skipped: skipped };
    }

    // --- repeat blocks: "*inc, sc 2* x2" or "*...* repeat from * once more"
    var repeatMult = 1;
    var rm = text.match(/\*\s*(?:repeat\s*from\s*\*?\s*)?(?:once more|x\s*(\d+)|(\d+)\s*times)/);
    if (rm) repeatMult = rm[1] ? +rm[1] : (rm[2] ? +rm[2] : 2);

    // --- "inc in next 3 sts" expands to three separate increases
    text = text.replace(/inc(?:rease)?\s+in\s+(?:the\s+)?next\s+(\d+)\s*sts?/g, function (_, n) {
      return new Array(+n + 1).join(' inc ');
    });

    // --- postfix multipliers: "inc twice", "dec twice"
    text = text.replace(/\b(inc|dec)\s+twice\b/g, '$1 $1');

    // --- counted stitches: "sc 3", "dc 13"
    text = text.replace(/\b(sc|dc|hdc|htr|tr|dtr)\s+(\d+)\b/g, function (_, op, n) {
      var rec = OPS[op];
      consumes += rec.consumes * (+n);
      produces += rec.produces * (+n);
      return ' ';
    });

    // --- bare operators
    var bare;
    var bareRe = /\b(sc|dc|hdc|htr|tr|dtr|inc|dec|sc2tog|dc2tog|ss|skip)\b/g;
    while ((bare = bareRe.exec(text))) {
      var rec2 = OPS[bare[1]];
      consumes += rec2.consumes;
      produces += rec2.produces;
    }

    if (repeatMult > 1) { produces *= repeatMult; consumes *= repeatMult; }

    // --- strip known filler. 'turn' and the turning chain are instructions,
    // not arithmetic, and must never mark a row as unparseable.
    var filler = /\b(and|in|the|a|an|each|st|sts|stitch|stitches|ch|chain|chains|from|hook|next|to|of|with|into|then|all|across|row|rows|rnd|rnds|round|rounds|space|sp|beg|beginning|first|last|same|both|layers|worked|work|turn|turning|starting|end|at|is|it|on|off|tie|fasten|aside|set|lightly|stuff|marker|place|continue|through|insert|again|once|more|repeat|times|twice|every|other|skip|2nd|3rd|4th|1st)\b/g;
    var leftovers = text.replace(bareRe, ' ')
      .replace(filler, ' ')
      .replace(/[\d,.:;*()\-\u2013]/g, ' ')
      .trim();
    if (leftovers.length > 2) { understood = false; skipped.push(leftovers); }

    if (produces === 0 && widthIn != null) {
      return { produces: null, consumes: null, understood: false, skipped: skipped };
    }

    return { produces: produces, consumes: consumes, understood: understood, skipped: skipped };
  }

  /* ------------------------------------------------------------- assemble */

  function analyse(text, opts) {
    opts = opts || {};
    var det = opts.dialect ? { dialect: opts.dialect, basis: 'user', evidence: { us: [], uk: [] }, scores: { us: 0, uk: 0 } }
                           : detectDialect(text);
    var lines = parseLines(text);
    var sections = [];
    var current = null;
    var confidenceBroken = false;

    lines.forEach(function (ln) {
      if (ln.kind === 'section') {
        current = { name: ln.name, rows: [] };
        sections.push(current);
        confidenceBroken = false;
        return;
      }
      if (ln.kind !== 'row') {
        if (current && current.rows.length === 0) {
          // Leading prose before any row: ignore silently.
        }
        return;
      }
      if (!current) { current = { name: 'Pattern', rows: [] }; sections.push(current); }

      var prev = current.rows.length ? current.rows[current.rows.length - 1].computed : null;
      var ev = evaluate(ln.body, prev, det);
      var tc = findTurningChain(ln.body, det.dialect);
      var decl = declaredCount(ln.body);

      var computed = ev.understood ? ev.produces : null;
      var confidence;

      // The honesty rule, and it is the whole point of the app:
      // a declared count we could not independently compute is NOT a match.
      // We did not verify it. Saying "matches" here would be a lie told by
      // omission, so it becomes "as printed" — copied from the pattern, not
      // checked against it.
      if (decl != null && computed != null) {
        confidence = (decl === computed) ? 'matches' : 'mismatch';
      } else if (decl != null) {
        confidence = 'as-printed';
      } else if (computed != null && !confidenceBroken) {
        confidence = 'worked-out';
      } else {
        confidence = 'not-sure';
      }

      if (confidence === 'mismatch' || confidence === 'not-sure') confidenceBroken = true;

      current.rows.push({
        label: ln.label,
        body: ln.body,
        computed: computed,
        declared: decl,
        shown: computed != null ? computed : decl,
        confidence: confidence,
        turningChain: tc,
        fromRange: !!ln.fromRange
      });
    });

    // A section whose first row we couldn't compute can still be drawn from
    // declared counts; the jagged edge marks the rest.
    sections.forEach(function (s) {
      s.widths = s.rows.map(function (r) { return r.shown; }).filter(function (n) { return n != null; });
      s.unsure = s.rows.map(function (r, i) { return r.confidence === 'not-sure' ? i : -1; })
                        .filter(function (i) { return i >= 0; });
    });

    return { dialect: det, sections: sections };
  }

  var api = { analyse: analyse, detectDialect: detectDialect, evaluate: evaluate,
              parseLines: parseLines, findTurningChain: findTurningChain,
              TURNING_CHAIN: TURNING_CHAIN, OPS: OPS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.StitchCore = api;
})(typeof window !== 'undefined' ? window : this);
