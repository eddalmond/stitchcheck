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

  /* -------------------------------------------------------------- parsing */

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
    var text = ' ' + body.toLowerCase().replace(/\([^)]*\)/g, ' ') + ' ';
    var skipped = [];
    var consumes = 0, produces = 0;
    var understood = true;

    // --- magic ring: "work 6 sc into a MR"  (checked before 'in each st')
    var mr = text.match(/work\s+(\d+)\s*(?:sc|dc)\s+(?:into|in)\s+(?:a\s+)?(?:mr|magic ring)/);
    if (mr) return { produces: +mr[1], consumes: 0, understood: true, skipped: skipped };

    // --- "sc in each st" : consume the whole previous row, produce the same.
    // Must come AFTER the magic-ring case, or "work 6 sc into a MR" matches it.
    if (/in each st|sc across|dc across/.test(text)) {
      if (widthIn == null) return { produces: null, consumes: null, understood: false, skipped: skipped };
      return { produces: widthIn, consumes: widthIn, understood: true, skipped: skipped };
    }

    // --- chain start: "ch 8 ... sc in each ch" => 7 stitches, not 8.
    // The turning chain is not a stitch, and starting in the 2nd chain spends
    // one more. Off-by-one here poisons every later row, so it is explicit.
    var chStart = text.match(/\bch\s+(\d+)\b/);
    if (chStart && /in each ch|in 2nd ch|starting in/.test(text)) {
      var chains = +chStart[1];
      var from = /2nd\s+ch/.test(text) ? 2 : 1;
      var made = chains - from + 1;
      return { produces: made, consumes: 0, understood: true, skipped: skipped };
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

  var api = { analyse: analyse, detectDialect: detectDialect, evaluate: evaluate, parseLines: parseLines, OPS: OPS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.StitchCore = api;
})(typeof window !== 'undefined' ? window : this);
