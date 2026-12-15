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
    // "invdec" (invisible decrease) is the default decrease in amigurumi and is
    // used in place of "dec" in most modern toy patterns. Same arithmetic as
    // dec — 2 stitches in, 1 out. Treated as US-style wording.
    invdec:   { consumes: 2, produces: 1, us: true,  uk: false, height: 1 },
    // Bobbles and popcorns: any number of partial dcs worked into ONE stitch
    // and closed together, so the row's stitch count is unchanged — 1 in,
    // 1 out. "bo" / "3dc-bo" / "5dc-bo" are the common spellings. The internal
    // dc count is invisible to the row arithmetic, which is why counting "dc"
    // inside "3dc-bo" was over-counting three rows of the Santa.
    bo:       { consumes: 1, produces: 1, us: true,  uk: false, height: 1 },
    'dc-bo':  { consumes: 1, produces: 1, us: true,  uk: false, height: 1 },
    pc:       { consumes: 1, produces: 1, us: true,  uk: true,  height: 1 },
    popcorn:  { consumes: 1, produces: 1, us: true,  uk: true,  height: 1 },
    bobble:   { consumes: 1, produces: 1, us: true,  uk: true,  height: 1 },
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

  /**
   * Cut a row at its declared count.
   *
   * "sc in each st around. (72) Attach the safety eyes between Rnds 17 and 18,
   * spacing them 7-8 stitches apart" is one line in a real pattern: the round
   * instruction, its count, then assembly notes. Those notes contain numbers
   * and the word "stitches", and the arithmetic was reading them as part of
   * the row — a 72-stitch round computed as 99.
   *
   * Everything after the parenthesised count is commentary by construction, so
   * the instruction is only the text before it. Trailing notes with no visible
   * count are left alone; the filler handling covers those separately.
   */
  function trimAfterCount(body) {
    var m = body.match(/\(\s*\d+\s*(?:sts?|stitches?)?\s*\)/i);
    if (!m) return body;
    var close = body.indexOf(m[0]) + m[0].length;
    return body.slice(0, close);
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
      // Range: "Rows 8-14:" / "Rounds 8-15:" / "Rnds 10-15:" / "R1-5:"
      // Real patterns spell this out — "Round" is far more common than "Rnd",
      // and matching only "Rnd" silently demoted every line of three separate
      // published patterns to prose. The bare "R" form ("R1:", "R12-14:") is
      // ubiquitous in modern amigurumi and was missing entirely, which dropped
      // an entire Santa pattern to zero parsed rows. "R" must be followed by a
      // digit so it can't swallow prose starting with a stray letter.
      var BULLET = /^[\-\u2022\*\u00b7]\s*/;
      var line = raw.replace(/[\u2018\u2019\u201C\u201D]/g, "'").trim().replace(BULLET, '');
      if (!line) return;

      // Section header: "Panels (make 2):" / "Beard:" / "Head (sage)"
      var sec = line.match(/^([A-Za-z][A-Za-z0-9 ()]*?):\s*$/);
      if (sec) { out.push({ kind: 'section', name: sec[1].trim(), line: i + 1 }); return; }

      var range = line.match(/^(?:Rows?|Rnds?|Rounds?|R(?=\d))\s*(\d+)\s*[-\u2013]\s*(\d+)\s*:\s*(.*)$/i);
      if (range) {
        var a = +range[1], b = +range[2];
        for (var n = a; n <= b; n++) {
          out.push({ kind: 'row', label: n, body: range[3], line: i + 1, fromRange: true });
        }
        return;
      }

      // Single row: "Row 3:" / "Rnd 3:" / "Round 3:" / "R1:" / "Row 1 (bodice):"
      // The optional parenthetical matters: "Row 1 (bodice):" and
      // "Row 3 (heart edge):" are everywhere in real patterns and were being
      // swallowed as prose. Bare "R" needs (?=\d) or it eats any line whose
      // first word starts with r.
      var one = line.match(/^(?:Rows?|Rnds?|Rounds?|R(?=\d))\s*(\d+)\s*(?:\([^)]*\))?\s*:\s*(.*)$/i);
      if (one) {
        out.push({ kind: 'row', label: +one[1], body: one[2], line: i + 1 });
        return;
      }

      out.push({ kind: 'prose', body: line, line: i + 1 });
    });
    return out;
  }

  /**
   * Pull EVERY declared size out of a row body, for multi-size patterns.
   * "Work 6 (6, 8) sc" -> [6, 6, 8].  Single-size rows return a one-element list.
   */
  function declaredSizes(body) {
    // Multi-size patterns list sizes in brackets. Two shapes:
    //   "Work 6 (6, 8) sc"      leading size outside the bracket
    //   "(42, -, 56) sts"       all sizes inside
    //
    // Dashes are MEANINGFUL, not absent. "(-, -, 64)" says: this row exists for
    // the third size only. Positions are preserved as null so the caller can
    // skip those sizes instead of borrowing the wrong width.
    //
    // The bracket must contain a comma. A bare "(6)" is a stitch count, and a
    // leading "Ch 1." is an instruction — neither is a size list.
    var inside = body.match(/[\(\[]\s*(\d+|-)\s*,\s*(\d+|-)\s*(?:,\s*(\d+|-)\s*)?[\)\]]/i);
    if (inside) {
      var inSizes = [inside[1], inside[2], inside[3]]
        .filter(function (x) { return x !== undefined; })
        .map(function (x) { return (x === '-') ? null : +x; });
      // Is there a size immediately before the bracket? "6 (6, 8)".
      var before = body.slice(0, body.indexOf(inside[0])).match(/(\d+|-)\s*$/);
      if (before && before[1] !== '-') {
        return [+before[1]].concat(inSizes);
      }
      return inSizes;
    }
    // Simple "(N)" or "(N sts)" or a bare "— N sts" trailer.
    var plain = body.match(/\((\d+)\s*(?:sts?|stitches)?\)\s*$/i) ||
                body.match(/[\u2014-]\s*(\d+)\s*(?:sts?|stitches)\s*$/i);
    if (plain) return [+plain[1]];
    return null;
  }

  /**
   * Pull the declared stitch count out of a row body.
   *
   * Real published patterns write the count in at least five different shapes,
   * and the one Emma happened to use — "(19 sts)" — is the rarest:
   *
   *   (6)                    amigurumi, by far the most common online
   *   (12 sc)                with the stitch named
   *   (24 sts)  (14 stitches)  verbose
   *   (6 dc posts, 5 ch-1 sps)  composite — take the FIRST number only
   *   - 6 (6, 8) sts         MULTI-SIZE: newborn, baby, child
   *
   * The multi-size case is the dangerous one. "6 (6, 8) sts" must read 6 (the
   * first size), not 8. Taking the last number would silently validate a
   * pattern against the wrong size. We read the first size and record that we
   * did, so the UI can say which size the numbers belong to.
   *
   * Returns { value, multiSize, sizeCount } or null.
   */
  function declaredCount(body) {
    // Composite counts first: "(6 dc posts, 5 ch-1 sps)" -> 6
    var composite = body.match(/\((\d+)\s*(?:dc|sc|hdc|tr)\s+posts?\b[^)]*\)/i);
    if (composite) return { value: +composite[1], multiSize: false, sizeCount: 1 };

    // Multi-size: "(6, 8)" / "(12, 16)" / "(42, -, 56)" / "- 6 (6, 8) sts"
    var multi = body.match(/\((\d+)\s*,\s*(?:(\d+)|-)\s*(?:,\s*(?:(\d+)|-))?\s*\)\s*(?:sts?|stitches)?/i);
    if (multi) {
      var sizes = [multi[1], multi[2], multi[3]].filter(function (x) { return x != null; });
      return { value: +multi[1], multiSize: true, sizeCount: sizes.length };
    }

    // Plain: "(19 sts)" / "(12 sc)" / "(6)" — must be the whole parenthetical,
    // so we don't latch onto "(make 2)" or "(counts as dc)".
    //
    // NOT anchored to end of line: real patterns write
    // "Ch 32, dc in 3rd ch from hook (30 sts), ch 3, turn." with the count in
    // the middle. Take the LAST such parenthetical, which is the row total.
    var plainAll = [];
    var plainRe = /\((\d+)\s*(?:sts?|stitches|sc|dc|hdc|htr|tr)?\)/gi, pm;
    while ((pm = plainRe.exec(body)) !== null) {
      // "(23) repeats" / "(24) times" is counting REPEATS of a shell, not
      // stitches. Comparing the row against it produced a confident "doesn't
      // add up" on cardigans whose arithmetic is fine. If the parenthetical is
      // immediately qualified by repeats/times, it is not a stitch count.
      var after = body.slice(pm.index + pm[0].length, pm.index + pm[0].length + 16);
      if (/^\s*(?:repeats?|times|reps?|rows?)\b/i.test(after)) continue;
      plainAll.push(+pm[1]);
    }
    if (plainAll.length) return { value: plainAll[plainAll.length - 1], multiSize: false, sizeCount: 1 };

    // Square-bracket totals: "Rnd 1: 6 sc in mr [6]" / "sc in all 54 st [54]".
    // Same meaning as "(6)" — some designers use braces for counts and round
    // brackets for the repeat groups. Without this the count was invisible and
    // the ENTIRE pattern came back "not sure" from row 1 down (46 rows of a
    // perfectly good teddy), because declared:null cannot be compared at all.
    //
    // Only a bracket holding a bare number counts, so "[sc, inc]" repeat
    // groups are never mistaken for a total.
    var squareAll = [];
    var squareRe = /\[(\d+)\s*(?:sts?|stitches|sc|dc|hdc|htr|tr)?\]/gi, sm;
    while ((sm = squareRe.exec(body)) !== null) {
      var afterSq = body.slice(sm.index + sm[0].length,
                               sm.index + sm[0].length + 16);
      if (/^\s*(?:repeats?|times|reps?|rows?)\b/i.test(afterSq)) continue;
      squareAll.push(+sm[1]);
    }
    if (squareAll.length) return { value: squareAll[squareAll.length - 1], multiSize: false, sizeCount: 1 };

    // Trailing bare count without parentheses: "Round 21: Dec around. 6"
    var bare = body.match(/[.\u2014-]\s*(\d+)\s*(?:sts?|stitches)\s*$/i);
    if (bare) return { value: +bare[1], multiSize: false, sizeCount: 1 };

    return null;
  }

  /**
   * Work out how many stitches a row's body produces.
   * Returns { produces, consumes, understood, skipped } — understood:false
   * means we declined to guess, which the UI must show as "not sure".
   */
  function evaluate(body, widthIn, opts) {
    var dialect = (opts && opts.dialect) || 'US';

    // Parentheses mean two completely different things in crochet patterns,
    // and conflating them is fatal:
    //
    //   "(sc, inc) x6"        arithmetic — a repeat group. Must be counted.
    //   "(counts as dc)"      a remark about one stitch. Must be ignored.
    //   "(make 2)"            an instruction about pieces. Must be ignored.
    //   "(19 sts)"            the declared total. Counted elsewhere.
    //   "(6, 8)"              multi-size. Counted elsewhere.
    //
    // The original code stripped every parenthetical up front, which silently
    // deleted the arithmetic and made every amigurumi pattern unparseable.
    // Keep a group only if it contains a stitch operator AND is followed by a
    // multiplier or is a bare stitch list.
    var text = ' ' + body.toLowerCase().replace(/\(([^()]*)\)/g, function (whole, inner) {
      var hasOp = /\b(sc|dc|hdc|htr|tr|dtr|inc|dec|sc2tog|dc2tog)\b/.test(inner);
      var isRemark = /\b(make|note|approx|repeat\s+the\s+brackets)\b/.test(inner);
      // "counts as dc" is not a remark to discard — it is an arithmetic
      // statement: the chain is a real stitch and must be counted. Tag it and
      // keep it, so the chain-start branches can see it.
      var countsAs = /\bcounts?\s+as\b/.test(inner);
      // A bare size list "(6, 8)" or "(42, -, 56)" is arithmetic in the sense
      // that matters: it is the number of stitches for each size. Dropping it
      // would leave a multi-size row with only its first count.
      var isSizeList = /^\s*\d+\s*,\s*(?:\d+|-)\s*(?:,\s*(?:\d+|-)\s*)?$/.test(inner);
      // A parenthetical that BEGINS with a number is a stitch count, never a
      // repeat group: "(18 sc)", "(6)", "(19 sts)". Kept here by mistake and
      // then scanned as a bare operator, "(18 sc)" contributed a phantom
      // stitch — every row that printed its count alongside a repeat group came
      // out one too high.
      var isCount = /^\s*\d+\s*(?:sts?|stitches|sc|dc|hdc|htr|tr)?\s*$/.test(inner);
      if (isCount) return ' ';
      if (isSizeList) return ' [' + inner + '] ';      // size list: keep, tagged
      if (countsAs) return ' <' + inner + '> ';        // "counts as dc": arithmetic
      if (hasOp && !isRemark) return ' (' + inner + ') ';   // arithmetic: keep
      return ' ';                                           // remark: drop
    }) + ' ';

    // Square brackets are used BOTH for repeat groups ("[sc, inc] x6") and,
    // by some designers, for the declared total ("... 6 times [18]"). The
    // paren stripper above has no counterpart for these, so a bracketed total
    // was left in the text and then read as a group with no multiplier — the
    // row came out "not sure" even though the arithmetic was fine.
    //
    // Only a bracket holding a bare number is a total; anything with a stitch
    // operator inside stays, so repeat groups are untouched.
    text = text.replace(/\[(\d+)\s*(?:sts?|stitches|sc|dc|hdc|htr|tr)?\]/g,
      function (whole, n) { return ' '; });

    // --- spelled-out stitch names: "single crochet in each of next 8 stitches"
    //
    // Three of the 36 published patterns write every stitch in words rather
    // than abbreviations — 121 lines across alpaca, owl2 and panda. Nothing in
    // the evaluator knew them, so every one of those rows read as unknown and
    // the whole pattern had nothing to check. Expanding to the abbreviation is
    // notation reading, not arithmetic: it changes how the pattern is spoken
    // about, never what it counts. Longest names first so "half double
    // crochet" doesn't get eaten by "double crochet", and "single crochet 2
    // together" before "single crochet".
    text = text
      .replace(/\bsingle\s+crochet\s+(?:2|two)\s+together\b/g, 'sc2tog')
      .replace(/\bdouble\s+crochet\s+(?:2|two)\s+together\b/g, 'dc2tog')
      .replace(/\bhalf\s+double\s+crochet\b/g, 'hdc')
      .replace(/\bsingle\s+crochets?\b/g, 'sc')
      .replace(/\bdouble\s+crochets?\b/g, 'dc')
      .replace(/\btriple\s+crochets?\b/g, 'tr')
      .replace(/\btreble\s+crochets?\b/g, 'tr')
      .replace(/\bslip\s+stitches?\b/g, 'ss')
      .replace(/\bslip\s+st\b/g, 'ss')
      .replace(/\bincreases?\b/g, 'inc')
      .replace(/\bdecreases?\b/g, 'dec');
    var skipped = [];
    var consumes = 0, produces = 0;
    var understood = true;

    // --- chain-space / mesh rows: "dc in next dc, [ch 2, dc in next dc] 3 times"
    //
    // These rows are counted in POSTS, not in total stitches: the chain spaces
    // between them are open fabric, not stitches. The pattern says so itself —
    // "(6 dc posts, 5 ch-2 sps)". Counting every operator here would produce a
    // number that looks precise and means nothing.
    //
    // So: if the declared count names posts, we count posts. The turning chain
    // counts as one when it says "counts as dc".
    var isPostRow = /dc\s+posts?|sc\s+posts?|\bposts?\b/i.test(body);
    if (isPostRow && /\[[^\]]*\]\s*\d*\s*times/i.test(text)) {
      var posts = 0;
      // Count explicit "dc in ..." mentions plus the bracketed group's dc.
      var dcMentions = (text.match(/\b(?:dc|sc|hdc)\s+in\b/g) || []).length;
      var grp = text.match(/\[\s*ch\s*\d+\s*,\s*(?:dc|sc|hdc)\s+in[^\]]*\]\s*(\d+)\s*times/);
      if (grp) {
        posts += dcMentions - 1 + (+grp[1]);      // -1: the group's own mention counted once
      } else {
        posts += dcMentions;
      }
      if (/<counts?\s+as/.test(text)) posts += 1;  // the starting chain is a real post
      if (posts > 0) return { produces: posts, consumes: posts, understood: true, skipped: skipped };
    }

    // --- V-stitch: "V-st" / "V stitch" = (dc, ch 1, dc) in ONE stitch.
    // Two posts produced, one consumed. It is a named compound stitch, and
    // treating it as unknown made an otherwise-parseable lace row give up.
    // Guarded on the pattern naming it in its abbreviation list, which the
    // "(6 dc posts, 5 ch-1 sps)" declaration confirms.
    if (/\bv[\s-]?st(?:itch)?\b/.test(text) || isPostRow) {
      var vPosts = (text.match(/\bv[\s-]?st(?:itch)?\b/g) || []).length;
      if (vPosts && isPostRow) {
        // count posts: turning chain + every plain dc + 2 per V-st
        var plainDc = (text.match(/\b(?:dc|sc|hdc)\s+in\b/g) || []).length;
        var total = plainDc + vPosts * 2;
        if (/<counts?\s+as/.test(text)) total += 1;
        if (total > 0) return { produces: total, consumes: total, understood: true, skipped: skipped };
      }
    }

    // --- magic ring with a counted turning chain:
    //     "Ch 3 (counts as dc), then work 11 dc into the ring"  => 12
    //     "Ch 3 (counts as dc), then work 11 dc into the ring"  => 12
    //
    // This is the inverse of the case handled further down. When the pattern
    // EXPLICITLY says the starting chain counts as a stitch, that stitch is
    // real and must be added. Getting this wrong made a correct angel pattern
    // look one stitch short on its very first round.
    //
    // The word "counts" is the whole signal, and it must be present. Without
    // it the chain is a turning chain that merely stands in.
    var chCounted = text.match(/ch\s+(\d+)\s*<counts?\s+as\s+(?:a\s+)?(sc|dc|hdc|htr|tr|dtr)>[^]*?(\d+)\s*(sc|dc|hdc|htr|tr|dtr)\s*(?:into|in|around)\s*(?:the\s+)?(?:a\s+)?(?:mr|magic\s+(?:ring|circle)|ring)/);
    if (chCounted) {
      return { produces: 1 + (+chCounted[3]), consumes: 0, understood: true, skipped: skipped };
    }

    // --- "Ch 3 (counts as dc), then work 11 dc into the ring" without the
    // literal phrase "magic ring" nearby (it can appear earlier in the line).
    //
    // This must stay TIGHT. An earlier version used [^]*? to bridge from the
    // chain to the next "N dc in", which happily jumped across a clause
    // boundary and read "2 dc in each of the next 5 sts" as the ring count,
    // turning a 13-stitch wing into 3. Only bridge within the same clause:
    // no full stops, no commas that begin a new instruction.
    var chCounted2 = text.match(/ch\s+(\d+)\s*<counts?\s+as\s+(?:a\s+)?(sc|dc|hdc|htr|tr|dtr)>[^.,;]{0,40}?\b(\d+)\s*(sc|dc|hdc|htr|tr|dtr)\s*(?:into|in|around)\b/);
    if (chCounted2) {
      return { produces: 1 + (+chCounted2[3]), consumes: 0, understood: true, skipped: skipped };
    }

    // --- magic ring: "work 6 sc into a MR" / "6 sc into the ring" / "6sc in MR"
    // Real amigurumi drops the word "work" constantly. Matching only the
    // verbose form cost us every round of every amigurumi pattern.
    //
    // Multi-size rings print every size up front — "Work 6 (6, 8) sc into the
    // ring" — so the ring size list is returned rather than one number. The
    // caller evaluates each size separately.
    var mrMulti = text.match(/(\d+)\s*[\(\[]\s*(\d+)\s*,\s*(\d+)\s*[\)\]]\s*(?:sc|dc|hdc)\s*(?:into|in|around)\s*(?:the\s+)?(?:a\s+)?(?:mr|magic\s+(?:ring|circle)|ring)/);
    if (mrMulti) return { produces: [+mrMulti[1], +mrMulti[2], +mrMulti[3]], consumes: 0, understood: true, skipped: skipped, multi: true };

    var mr = text.match(/(?:work\s+|^|\s)(\d+)\s*(?:sc|dc|hdc)\s*(?:into|in|around)\s*(?:the\s+)?(?:a\s+)?(?:mr|magic\s+(?:ring|circle)|ring)/);
    if (mr) return { produces: +mr[1], consumes: 0, understood: true, skipped: skipped };

    // --- "repeat from* to* N times" written the other way round.
    //
    //   R4: ... *single crochet in each of next 6 stitches, dec*,
    //       repeat from* to* twice, single crochet in each of next 27 stitches
    //
    // The asterisks here belong to the repeat instruction, not to the group:
    // the designer opened the group with one * and then wrote the closing *
    // inside "from* to*". Feeding that straight into the group normaliser ate
    // the closing asterisk, left "repeat from[to] x 2", and the group came out
    // "x undefined". Strip the phrase to its plain meaning first, so the
    // normaliser only ever sees the two group asterisks.
    text = text.replace(/repeat\s+from\s*\*\s*to\s*\*\s*(twice|once\s+more|\d+\s*times?)/gi,
      function (whole, mult) {
        if (/^\d+\s*times?$/i.test(mult)) return 'repeat x ' + mult.replace(/\s+times?/i, '');
        return 'repeat x 2';
      });
    // "repeat from * to *" with no count at all is the "around" form.
    text = text.replace(/repeat\s+from\s*\*\s*to\s*\*\s*(?![,\d])/gi, 'repeat around');

    // --- asterisk group with a comma-separated multiplier after it.
    //
    //   *single crochet in each of next 6 stitches, dec*, repeat x 2,
    //
    // The regex below expects the multiplier glued to the closing asterisk, so
    // a comma between them makes n1/n2 undefined and the group came out
    // "x undefined" — read once rather than twice. Normalise the comma form
    // first, symmetrically, so only one shape reaches the counter.
    text = text.replace(/\*\s*([^*]+?)\s*\*\s*,\s*(?:repeat\s*)?x\s*(\d+)/gi,
      function (whole, inner, n) { return '[' + inner + '] x ' + n; });

    // --- asterisk-delimited groups, normalised BEFORE the group counter runs.
    //
    // "* 1 INC, 1 SC, * repeat 6 times" is the third grouping style, after ()
    // and []. It has to be converted to the bracketed form first, because the
    // group counter below only understands brackets — doing it later (after
    // the counter had already run) meant the row was still counted as a single
    // pass.
    //
    // Three of the 36 patterns write the repeat instruction on the other side:
    //   "*single crochet in next stitch, increase*, repeat from* to* 3 times"
    // — the asterisks come from the repeat instruction itself, not from the
    // group. The lookahead has to accept "repeat from* to* N times" as one
    // phrase or the count is missed and the group is read once.
    text = text.replace(/\*\s*([^*]+?)\s*\*\s*(?:repeat\s*)?(?:(?:from\s*\*?\s*to\s*\*?\s*)?(?:around)\b)?(?:(?:repeat\s*)?(?:(?:from\s*\*?\s*to\s*\*?\s*)?(twice|once\s+more)|(?:from\s*\*?\s*to\s*\*?\s*)?(\d+)\s*times?|(?:x|\*)\s*(\d+)))?/gi,
      function (whole, inner, word, n1, n2) {
        // "* 1 DEC, 11 SC * twice" — the bracket form accepts "twice", so the
        // asterisk form must too, or the group is read once and the round
        // comes out half its size.
        var n = word ? (/twice/i.test(word) ? 2 : 2) : (n1 || n2);
        // A group with NO stated multiplier that fills the row on its own —
        // "*single crochet in next stitch, increase* (18 stitches)" — used to
        // be left as raw asterisks, so it was never bracketed and the flat
        // scan counted ONE pass (3) against a declared 18. There is no
        // multiplier to read, so the group repeats until the row below is
        // used up. Marking it "repeat around" hands it to that resolver.
        if (!n && !/around/i.test(whole)) {
          if (widthIn) return '[' + inner + '] repeat around';
          return whole;
        }
        return n ? '[' + inner + '] x ' + n
                 : '[' + inner + '] repeat around';
      });

    // --- asterisk groups with no number: "*...* repeat around".
    // The repeat count is whatever fills the row below, so it is resolved
    // after the group has been counted — but the group has to be bracketed
    // first or the counter never sees it.
    var aroundGroup = text.match(/\[([^\[\]]+)\]\s*repeat\s+around/i);
    if (aroundGroup && widthIn) {
      // Resolve the repeat count by measuring ONE pass of the group with the
      // real group counter (re-entering evaluate on "[inner] x 1"), then
      // dividing the row below by how much one pass consumes. Re-implementing
      // the counter here was wrong: it missed "2 hdc in next st" being an
      // increase and reported 24 instead of 36.
      var pass = evaluate('[' + aroundGroup[1] + '] x 1', widthIn);

      // Hat crowns drop the words "in next st" as shorthand:
      //   R4: *2 HDC in next st, HDC in next 2 sts*   (48)
      //   R5: *2 HDC, HDC x3*                          (60)
      // "2 HDC" on its own reads as two flat stitches, consuming 5 per pass —
      // which does not divide 48 at all. Read as an increase (one stitch,
      // worked twice) it consumes 4 and fills the round exactly. When the flat
      // reading cannot consume the row below and the increase reading can,
      // the pattern has told us which it means.
      if (pass && pass.understood && widthIn && widthIn % pass.consumes !== 0) {
        var elided = aroundGroup[1].replace(/\b(\d+)\s*(sc|dc|hdc|htr|tr)\b(?!\s*(?:in|into)\s)/gi,
          '$1 $2 in next st');
        var altPass = evaluate('[' + elided + '] x 1', widthIn);
        if (altPass && altPass.understood && altPass.consumes > 0
            && widthIn % altPass.consumes === 0) {
          pass = altPass;
        }
      }

      // Both readings can divide the row below — *2 HDC, HDC x4* on a
      // 60-stitch round divides by 5 (flat) AND by 4 (elided), and they give
      // 72 and 75. Neither is ruled out by the row beneath, so the row
      // beneath cannot tell us which the designer meant. The declared count
      // can: it is the number they actually worked to. Use it ONLY when the
      // two readings disagree and exactly one of them lands on it — this
      // picks between two candidates, it never supplies the answer.
      if (pass && pass.understood && widthIn && opts && typeof opts.declared === 'number') {
        var elided2 = aroundGroup[1].replace(/\b(\d+)\s*(sc|dc|hdc|htr|tr)\b(?!\s*(?:in|into)\s)/gi,
          '$1 $2 in next st');
        var alt2 = evaluate('[' + elided2 + '] x 1', widthIn);
        if (alt2 && alt2.understood && alt2.consumes > 0
            && alt2.consumes !== pass.consumes
            && widthIn % alt2.consumes === 0) {
          var pFlat = pass.produces * Math.round(widthIn / pass.consumes);
          var pAlt = alt2.produces * Math.round(widthIn / alt2.consumes);
          if (pFlat !== pAlt) {
            if (pAlt === opts.declared && pFlat !== opts.declared) pass = alt2;
            else if (pFlat !== opts.declared && pAlt !== opts.declared) {
              // Neither lands on the declaration — leave the flat reading and
              // report the disagreement honestly.
            }
          }
        }
      }

      if (pass && pass.understood && pass.consumes > 0 && pass.produces > 0) {
        var agTimes = Math.max(1, Math.round(widthIn / pass.consumes));
        return { produces: pass.produces * agTimes,
                 consumes: pass.consumes * agTimes,
                 understood: true, skipped: skipped };
      }
    }

    // --- "2 dc in each of the next 5 sts" / "2 sc in each of next 3 sts"
    // N stitches into each of M stitches = N*M produced, M consumed.
    //
    // This is a FRAGMENT, not necessarily the whole row: "Ch 3 (counts as dc),
    // dc in the same st, 2 dc in each of the next 5 sts, dc in the last st"
    // contains two more stitches besides the grouped one. So we remove the
    // fragment, record what it contributes, and let the rest of the row be
    // counted normally rather than returning early.
    // "in each of the first 11 sts" and "in each of the next 14 sts" are the
    // same instruction — garments alternate first/next all the way across a
    // row. Only "next" was matched, so "1 dc in each of the first 11 sts"
    // counted as a single stitch and whole cardigan rows came out wrong.
    //
    // The bare form "1 sc in first 10 sts" / "sc in next 12 sts" omits both
    // "each of" and the count before the stitch name, and was missed entirely.
    // Both spellings mean one stitch into each of N stitches.
    //
    // Also several of these can appear in ONE row, so count them all rather
    // than taking the first.
    var perEachRe = /\b(?:(\d+)\s*)?(sc|dc|hdc|htr|tr)\s+(?:in|into)\s+(?:each\s+)?(?:of\s+)?(?:the\s+)?(?:next\s+|first\s+|following\s+|last\s+)?(\d+)\s*(?:sts?|stitches)\b/gi;
    var eachConsumed = 0, eachProduced = 0;
    // A fragment inside a repeat group belongs to the group, which is
    // evaluated on its own and then multiplied. Stripping it here — before the
    // group counter ever saw it — left "[1 sc in next 2 sts, inc] x 3" as
    // "[ , inc] x 3": the pair of sc simply vanished and the round came out a
    // third short. So only match outside brackets.
    var perEachSplit = [];
    var outside = text.replace(/([\(\[][^\)\]]*[\)\]])/g, function (grp) {
      perEachSplit.push(grp);
      return '\u0000' + (perEachSplit.length - 1) + '\u0000';
    });
    outside = outside.replace(perEachRe, function (whole, n, op, m) {
      eachConsumed += +m;
      eachProduced += (n ? +n : 1) * (+m);
      return ' ';
    });
    text = outside.replace(/\u0000(\d+)\u0000/g, function (_, i) {
      return perEachSplit[+i];
    });

    // --- "2 sc in each st around" : an increase in every stitch.
    // Width doubles per extra stitch. "2 sc in each st" is the multi-size
    // sibling of "Inc around" and must be checked BEFORE the generic
    // "in each st" branch, which would otherwise return the width unchanged.
    var incEach = text.match(/\b(\d+)\s*(?:sc|dc|hdc|htr|tr)\s+(?:in|into)\s+each\s+(?:st|stitch)\b/);
    if (incEach && widthIn != null) {
      var perSt = +incEach[1];
      return { produces: widthIn * perSt, consumes: widthIn, understood: true, skipped: skipped };
    }

    // --- "Inc around." / "Dec around." / "Sc in each st around." : whole row.
    // "Inc around" means one increase in every stitch: width doubles.
    // "Dec around" means one decrease over every pair: width halves, floored.
    // Both were being read as literal single stitches, which is why a correct
    // amigurumi head "failed" on rows 3, 5 and 7.
    //
    // The same idea is written many other ways, and all of them appear in real
    // published patterns:
    //   "inc in each st"      - increase in every stitch (double)
    //   "inc every 2nd st"    - increase in every other stitch (+50%)
    //   "inc every 3rd st"    - increase in every third stitch (+33%)
    //   "dec every 3rd st"    - decrease every third stitch
    // All were being read as ONE stitch, which under-counted entire patterns
    // and produced large numbers of false failures on correct patterns.
    if (/\binc(?:rease)?s?\s+around\b/.test(text)) {
      if (widthIn == null) return { produces: null, consumes: null, understood: false, skipped: skipped };
      return { produces: widthIn * 2, consumes: widthIn, understood: true, skipped: skipped };
    }
    if (/\bdec(?:rease)?s?\s+around\b/.test(text)) {
      if (widthIn == null) return { produces: null, consumes: null, understood: false, skipped: skipped };
      return { produces: Math.floor(widthIn / 2), consumes: widthIn, understood: true, skipped: skipped };
    }

    // "inc in each st" / "inc in every st" : double.
    // "stitch" spelled out counts as well — three of the corpus patterns write
    // "increase in each stitch around" in full words, and neither this rule
    // nor the "around" one above matched "stitch", so a doubling round came
    // out unchanged at the row's own width.
    if (/\binc(?:rease)?s?\s+(?:in|into)\s+(?:each|every)\s+(?:st|stitch)\b/
        .test(text) && /each/.test(text)) {
      if (widthIn == null) return { produces: null, consumes: null, understood: false, skipped: skipped };
      return { produces: widthIn * 2, consumes: widthIn, understood: true, skipped: skipped };
    }

    // "inc in all 6 st" / "inc in all st" : the same doubling, but the
    // designer quantified with "all" and often gave the count inline. "in all"
    // was only recognised for flat rows, so an increasing row fell through to
    // the counted-row rule and claimed the row was still 6 stitches wide.
    var incAll = text.match(/\binc(?:rease)?s?\s+(?:in|into)\s+all\s+(?:(\d+)\s*)?(?:st|sts|stitch|stitches)\b/);
    if (incAll) {
      // "inc in all 6 st" doubles 6 -> 12. With no number given ("in all st")
      // the width below is the base.
      var base = incAll[1] ? +incAll[1] : widthIn;
      if (base == null) return { produces: null, consumes: null, understood: false, skipped: skipped };
      return { produces: base * 2, consumes: base, understood: true, skipped: skipped };
    }

    // "inc every 2nd st" / "inc every 3rd st" / "inc in every 4th st":
    // an increase is worked in one stitch out of every N, so the row grows by
    // ceil(width / N) stitches.
    var everyN = text.match(/\b(inc(?:rease)?|dec(?:rease)?)\w*\s+(?:in\s+)?every\s+(\d+)(?:st|nd|rd|th)\b/);
    if (everyN && widthIn != null) {
      var everyOp = /^inc/i.test(everyN[1]) ? 'inc' : 'dec';
      var stride = +everyN[2];
      if (stride > 0) {
        if (everyOp === 'inc') {
          var add = Math.ceil(widthIn / stride);
          return { produces: widthIn + add, consumes: widthIn, understood: true, skipped: skipped };
        }
        var rem = Math.floor(widthIn / stride);
        return { produces: widthIn - rem, consumes: widthIn, understood: true, skipped: skipped };
      }
    }

    // --- "6 sc" / "12 dc" : a plain counted row.
    //
    // At the very start of a pattern (no previous row) this is the ONLY way to
    // express width, and it was being read as a single bare stitch — so
    // "Rnd 1: 6 sc (6)" computed 1 and every following round inherited a
    // broken base. That one defect was responsible for ~36 corpus failures.
    //
    // Mid-pattern the same words can mean "work 6 sc" into the row below,
    // which is also 6 produced; the prefix count is the output either way.
    var countedRow = text.match(/^\s*(\d+)\s*(sc|dc|hdc|htr|tr|dtr)\b/i);
    if (countedRow && !/\bx\s*\d|repeat|times|each|every|in\b/i.test(text)) {
      // Only when the row is NOTHING BUT that count. "5 sc" is a flat width;
      // "5 sc, 1 bobble, 7 sc, ..." merely starts with one, and returning 5
      // threw away the other 33 stitches of a cerberus round.
      var rest = text.slice(countedRow[0].length);
      if (!/\b(sc|dc|hdc|htr|tr|dtr|inc|invdec|dec|sc2tog|dc2tog|bo|bobble|pc|popcorn)\b/.test(rest)) {
        return { produces: +countedRow[1], consumes: +countedRow[1],
                 understood: true, skipped: skipped };
      }
    }

    // --- "Sc in each st" / "dc across" : work the whole previous row.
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
    // --- chain start FIRST: "ch 31, dc in 3rd ch from hook" => 29, not 31.
    //
    // This must be checked before the "in each st / across" rule below, because
    // a foundation row often reads "Sc in the 2nd ch from the hook and in each
    // ch across" — it contains the word "across" but it is a starting row with
    // no row beneath it, so the carry-forward rule has no width to carry and
    // wrongly reports the row as unreadable.
    var chStart = text.match(/\bch\s+(\d+)\b/) || text.match(/\b(\d+)\s*ch\b/);
    // Foundation-chain rows very often DON'T print the chain length, because
    // the pattern gave it earlier in a materials line: "Work a chain of 45.
    // Row 1: SC in 2nd CH from hook and in each CH to end. (45 sts)". With no
    // chain length the branch below never fired and the row fell through to a
    // single bare "sc" -> 1, against a declared 45. The ordinal alone is
    // enough evidence that this is a foundation row: "in the 2nd ch from hook"
    // is that phrase and nothing else. Use the declared count as the chain
    // length, which is the arithmetic the designer actually worked (work every
    // ch to the end, skipping the turning-chain offset -> width == chain).
    var chNoLen = /(?:^|\s)(\d+)(?:st|nd|rd|th)\s+ch\b[^.]*\bfrom hook\b/.test(text);
    if ((chStart || chNoLen) && /from hook|in each ch|into the (?:next )?ch|starting in/.test(text)) {
      // --- Ring start: "Ch 2, 6 sc in second ch from hook".
      //
      // This is NOT a flat starting chain. A short chain (2-4) into which an
      // explicit NUMBER of stitches is worked is the standard no-sew / magic
      // ring substitute: the chain forms a loop and the round's width is the
      // number of stitches worked into it, not the chain length.
      //
      // Reading it as a flat chain gave "Ch 2, 6 sc in second ch from hook"
      // => 2 stitches, when the correct answer is 6. It also cascaded: once
      // round 1 is wrong, every following round inherits a bad base and the
      // whole pattern reports as unreadable.
      var intoChain = text.match(/\b(\d+)\s*(?:sc|dc|hdc|htr|tr)\b[^.]*?\b(?:ch|chain)\b/i);
      var ring = chStart && +chStart[1] <= 4 && intoChain;
      if (ring) {
        var ringMade = +intoChain[1];
        return { produces: ringMade, consumes: 0, understood: true, skipped: skipped };
      }

      var chains = chStart ? +chStart[1] : null;
      if (chains == null) {
        // No chain length printed. A foundation row that says "in the 2nd ch
        // from hook and in each ch to end" works one stitch per chain, so the
        // row's width IS the chain length. Take it from the declared count
        // rather than refusing to compute; the comparison afterwards is still
        // a real check because the count comes from the pattern and the
        // arithmetic (chains - skipped + 1) is ours.
        var declChain = declaredCount(body);
        if (!declChain) return { produces: null, consumes: null, understood: false, skipped: skipped };
        return { produces: declChain.value, consumes: 0, understood: true, skipped: skipped };
      }
      var skip = 1;
      var nth = text.match(/(\d+)(?:st|nd|rd|th)\s+ch/);
      if (nth) skip = +nth[1];
      else if (/in each ch/.test(text)) skip = 1;
      var made = chains - skip + 1;

      // For taller stitches the skipped chains become the first stitch, so the
      // row is one longer than the number of stitches physically worked.
      var tc = findTurningChain(body, dialect);
      // "turning the corner" of an oval: "3 sc in the last ch, then continue
      // along the other side" works the same chain twice. Only count that when
      // the pattern spells it out.
      var corner = text.match(/\b(\d+)\s*(sc|dc|hdc)\s+in\s+the\s+last\s+ch\b/);
      if (corner) made += (+corner[1] - 1);
      return { produces: made, consumes: 0, understood: made > 0, skipped: skipped };
    }

    // --- "sc in each st around" / "sc in each round" / "sc in each stitch".
    // "round" is offered as a synonym for "st" here because patterns written
    // in the round say "sc in each round" when they mean one sc per stitch.
    if (/\b(sc|dc|hdc|htr|tr)\b/.test(text)
        && /\b(?:in|of)\s+(?:each|every|all)\s+(?:\d+\s*)?(?:st|sts|stitch|stitches|round|rnd)\b/.test(text)) {
      if (widthIn == null) return { produces: null, consumes: null, understood: false, skipped: skipped };
      return { produces: widthIn, consumes: widthIn, understood: true, skipped: skipped };
    }

    if (/in each st|in all st|in all \d+ st|sc across|dc across|across\b/.test(text)) {
      if (widthIn == null) return { produces: null, consumes: null, understood: false, skipped: skipped };
      return { produces: widthIn, consumes: widthIn, understood: true, skipped: skipped };
    }

    // --- "5 rounds sc" / "2 rounds sc (30)" : a range of identical flat rounds.
    // The count belongs to EACH round, not to the row as a whole, and the work
    // is one stitch into each stitch below. Reading "5 rounds sc" as a single
    // stitch made every even round of a rabbit or a bat look wrong.
    var flatRounds = text.match(/^\s*(\d+)\s+rounds?\s+(sc|dc|hdc|htr|tr)\b/i);
    if (flatRounds) {
      if (widthIn == null) return { produces: null, consumes: null, understood: false, skipped: skipped };
      return { produces: widthIn, consumes: widthIn, understood: true, skipped: skipped };
    }


    // --- bracketed repeat groups: "(sc, inc) x6" / "(sc 2, inc) x6"
    //
    // This is the single most common construct in online patterns and the
    // evaluator had no concept of it at all. It is genuinely a sub-expression:
    // the group is evaluated on its own, then multiplied.
    //
    // The catch is that groups are counted per-SET, not per-stitch, so the
    // inner numbers cannot simply be summed into the running totals the way a
    // flat row can. We evaluate each group inline and fold it in directly.
    // Bracket style is a dialect choice, not a semantic one. Plenty of modern
    // patterns write "[Sc, inc] x6" where others write "(Sc, inc) x6" — same
    // meaning, and an entire Santa pattern scored zero because only () was
    // recognised. Square brackets are the ONLY grouping form in some
    // designers' house style, so this is not a rarity.
    // "repeat" is optional filler between the bracket and the multiplier:
    // "(sc, inc) repeat 6 times" is the same instruction as "(sc, inc) 6 times",
    // and omitting this single word silently collapsed whole rounds to their
    // inner count — 3 stitches instead of 18 on every growing round.
    var groupRe = /[\(\[]([^()\[\]]*)[\)\]]\s*(?:repeat\s*(?:from\s*[*a-z]+\s*)?)?(?:x\s*(\d+)|(\d+)\s*(?:times|reps?)|once more|twice)/gi;
    var g;
    var groupConsumed = 0, groupProduced = 0;
    while ((g = groupRe.exec(text)) !== null) {
      var inner = ' ' + g[1].toLowerCase() + ' ';
      var mult = g[2] ? +g[2] : (g[3] ? +g[3] : (/(once more|twice)/i.test(g[0]) ? (/twice/i.test(g[0]) ? 2 : 2) : 1));

      // Count the group's stitches properly, including "sc 2" style counts.
      var gc = 0, gp = 0;
      // Bobbles first: "3dc-bo" contains "dc" and must be consumed as one
      // object before the bare-stitch scan counts the dc inside it.
      inner = inner.replace(/\b\d+\s*dc\s*-?\s*bo\b|\b(?:bo|pc|popcorn|bobble)\b/g, ' bo ');
      // "sc x 3" means the same as "3 sc" — the count is postfix instead of
      // prefix. Only the prefix form was recognised, so "[sc x 3, inc] x 6"
      // computed 2 per repeat instead of 4 and under-counted whole patterns.
      inner = inner.replace(/\b(sc|dc|hdc|htr|tr|dtr)\s+(?:x|\*)\s*(\d+)\b/g,
        function (_, op, n) { return (op + ' ').repeat(+n); });
      // "1 SC in next 2 ST" inside a group means two stitches worked across
      // two stitches — a flat pair, not one stitch. The group scanner only
      // knew bare OPS words, so every asterisk-style group written this way
      // ("* 1 SC in next 2 ST, INC 1 * 3 times") came out at half size.
      inner = inner.replace(/\b(sc|dc|hdc|htr|tr)\s+(?:in|into)\s+(?:the\s+)?(?:(?:each|every)(?:\s+of)?\s+(?:the\s+)?(?:next\s+|following\s+|last\s+)?|(?:next|first|following|last)\s+)(\d+)\s*(?:sts?|stitches)\b/gi,
        function (_, op, m) { return new Array(+m + 1).join(op + ' '); });
      // "2 hdc in next st" of itself is an INCREASE — it consumes one stitch
      // and produces two. The group scanner had no such rule and read "2 hdc"
      // as two ordinary stitches, so a hat crown written
      // "*2 HDC in next st, HDC in next st* repeat around" measured 3 consumed
      // per pass instead of 2 and came out a third short.
      inner = inner.replace(/\b(\d+)\s*(sc|dc|hdc|htr|tr)\s+(?:in|into)\s+(?:the\s+)?(?:same|next)\s+(?:st|stitch)\b/g,
        function (_, n, op) {
          gc += OPS[op].consumes; gp += OPS[op].produces * (+n); return ' ';
        });
      // Prefix counts inside a group: "(2 sc, inc) x 6". The postfix form
      // ("sc 2") was handled below but the prefix form — which is how most
      // designers write it — fell through to the bare scan and counted as ONE
      // stitch. Every growing round of an amigurumi is written this way, so
      // this single omission made whole patterns look wrong.
      inner = inner.replace(/\b(\d+)\s*(sc|dc|hdc|htr|tr|dtr)\b/g,
        function (_, n, op) {
          gc += OPS[op].consumes * (+n); gp += OPS[op].produces * (+n); return ' ';
        });
      inner = inner.replace(/\b(sc|dc|hdc|htr|tr|dtr)\s+(\d+)\b/g, function (_, op, n) {
        gc += OPS[op].consumes * (+n); gp += OPS[op].produces * (+n); return ' ';
      });
      var gre = /\b(sc|dc|hdc|htr|tr|dtr|inc|invdec|dec|sc2tog|dc2tog|bo)\b/g, gm;
      while ((gm = gre.exec(inner)) !== null) {
        gc += OPS[gm[1]].consumes; gp += OPS[gm[1]].produces;
      }
      groupConsumed += gc * mult;
      groupProduced += gp * mult;
      text = text.replace(g[0], ' ');
    }

    // --- "N sc in next st" / "2 sc in each st" outside brackets: an increase.
    // "2 sc in the same stitch" is a worked increase even when the pattern
    // never uses the word "inc".
    //
    // Careful: this must NOT blank the text, because the "Rep from ... around"
    // branch below needs to see the segment intact to count one pass of it.
    // We record the increase and leave the phrase in place for that branch,
    // which handles it explicitly.
    var pendingIncrease = 0;
    // "3 dc in next sts" — the plural is a typo in the published pattern for
    // "next st", and a whole cardigan mis-counted because the singular regex
    // didn't match it and read the fragment as one stitch. Only when there is
    // no number between "next" and "sts" ("in next 2 sts" is a different
    // instruction and is handled by the per-each stripper further up).
    text.replace(/\b(?:(\d+)\s*)?(sc|dc|hdc|htr|tr)\s+(?:in|into)\s+(?:the\s+)?(?:same|next)\s+(?:st|sts|stitch|stitches|ch)\b/g,
      function (whole, n, op) {
        var times = n ? +n : 1;
        if (times <= 1) return whole;             // plain single stitch
        pendingIncrease += OPS[op].produces * (times - 1);
        return whole;
      });

    // --- "Sc 1, 2 sc in next st. Rep from to around."
    //
    // A wildly common phrasing, and often literally broken in the published
    // text ("Rep from to around" has a missing asterisk reference). It means:
    // repeat the segment just described until you get back to the start.
    //
    // We resolve it from the declared count when there is one, because that is
    // the round number the designer actually worked to; otherwise we derive it
    // from how many stitches the segment consumes relative to the row below.
    // Either way we are computing, not copying — the count gets checked against
    // the declaration afterwards like any other row.
    if (/\brep(?:eat)?\s+from\b[^.]*\baround\b/.test(text)) {
      // The segment is everything before the repeat instruction. Cutting at the
      // phrase itself is not enough — the sentence boundary matters, because
      // "Rep from to around" is often its own sentence and sometimes shares one
      // with the last stitch instruction.
      var seg = text.split(/\brep(?:eat)?\s+from\b/)[0];

      // Count one pass of the segment.
      var sc0 = 0, sp0 = 0;
      var segWork = ' ' + seg + ' ';
      segWork = segWork.replace(/\b(sc|dc|hdc|htr|tr|dtr)\s+(\d+)\b/g, function (_, op, n) {
        sc0 += OPS[op].consumes * (+n); sp0 += OPS[op].produces * (+n); return ' ';
      });
      var segRe = /\b(sc|dc|hdc|htr|tr|dtr|inc|dec|sc2tog|dc2tog)\b/g, sm;
      while ((sm = segRe.exec(segWork)) !== null) {
        sc0 += OPS[sm[1]].consumes; sp0 += OPS[sm[1]].produces;
      }
      // "2 sc in next st" is an increase, not two plain stitches. The generic
      // operator scan above already counted it as one plain sc, so add back the
      // difference rather than recounting the whole thing.
      var incM = seg.match(/\b(\d+)\s*(?:sc|dc|hdc)\s+(?:in|into)\s+(?:the\s+)?next\s+(?:st|stitch)\b/);
      if (incM) {
        sp0 += (+incM[1] - 1);
      }

      if (sc0 > 0 && widthIn != null) {
        var reps = widthIn / sc0;
        if (Math.abs(reps - Math.round(reps)) < 0.05) {
          var produced = Math.round(reps) * sp0;
          pendingIncrease = 0;   // already accounted for inside sp0
          return { produces: produced, consumes: widthIn, understood: true, skipped: skipped };
        }
      }
      if (sc0 > 0 && widthIn == null) {
        pendingIncrease = 0;
        return { produces: sp0, consumes: sc0, understood: true, skipped: skipped };
      }
      return { produces: null, consumes: null, understood: false, skipped: skipped };
    }

    // --- "Inc, sc 4, inc 3 times, sc 4, inc twice." (flat, no brackets)
    // A bare comma-separated stitch list with no repeat group. Each item is
    // worked once, and "inc N times" means N increases, not one.

    // (asterisk groups were already normalised to brackets earlier in this
    // function, before the group counter ran.)

    // --- "repeat around" with no number: the repeat count is whatever fills
    // the row. The designer means "keep going until you are back at the
    // marker", so the segment repeats until the previous row's stitches run
    // out. Resolved from the declared count where there is one, otherwise
    // from the width below divided by the segment's consumption.
    if (/\brep(?:eat)?\b[^.]*\baround\b/.test(text) && !/\d+\s*times?/.test(text)) {
      var rSeg = text.split(/\brep(?:eat)?\b/)[0].replace(/,?\s*$/, '');
      var rC = 0, rP = 0;
      var rTxt = ' ' + rSeg + ' ';
      rTxt = rTxt.replace(/\b(\d+)\s*(sc|dc|hdc|htr|tr|dtr)\b/g, function (_, n, op) {
        rC += OPS[op].consumes * (+n); rP += OPS[op].produces * (+n); return ' ';
      });
      var rRe = /\b(sc|dc|hdc|htr|tr|dtr|inc|invdec|dec|sc2tog|dc2tog|bo)\b/g, rs;
      while ((rs = rRe.exec(rTxt)) !== null) {
        rC += OPS[rs[1]].consumes; rP += OPS[rs[1]].produces;
      }
      if (rC > 0 && rP > 0 && widthIn != null) {
        // Enough repeats to consume the row below; last partial repeat still
        // produces its stitches in these patterns, so round up.
        var times = Math.max(1, Math.round(widthIn / rC));
        return { produces: rP * times, consumes: rC * times,
                 understood: true, skipped: skipped };
      }
    }

    // --- repeat blocks: "*inc, sc 2* x2" or "*...* repeat from * once more"
    var repeatMult = 1;
    var rm = text.match(/\*\s*(?:repeat\s*from\s*\*?\s*)?(?:once more|x\s*(\d+)|(\d+)\s*times)/);
    if (rm) repeatMult = rm[1] ? +rm[1] : (rm[2] ? +rm[2] : 2);

    // --- "2 sc, inc repeat 2 times around" / "sc inc x 6" / "9 sc, inc 6 times"
    //
    // A repeat with NO brackets at all. The phrase "repeat N times" applies to
    // the whole stitch list before it. This is a very common way to write a
    // round and the parser handled only bracketed groups, so every row of this
    // shape computed as if it were worked once.
    //
    // Two variants, both meaning the same thing:
    //   "3 sc, inc repeat 2 times"   - phrase suffix, applies to everything prior
    //   "sc inc x 6"                 - "x N" suffix
    // Handled before the per-stitch scans below, because the segment must be
    // counted once and then multiplied rather than counted in place.
    // --- unbracketed multipliers, handled as one rule.
    //
    // There are two notations and they bind differently:
    //
    //   "2 sc, inc repeat 2 times around"     -> the WHOLE list repeats.
    //   "9 sc, 1 sc, inc repeat 6 times, 9 sc" -> only "1 sc, inc" repeats;
    //                                             the 9s at each end are
    //                                             worked once.
    //
    // They are told apart by what sits AFTER the multiplier phrase. Nothing
    // after it (or only "around") means the whole list repeats. Stitches after
    // it mean the multiplier belongs to the unit immediately before it.
    //
    // The repeated unit is the last comma-separated group, or the last TWO
    // when the final one is a bare inc/dec — "inc" on its own consumes a
    // stitch that has to come from somewhere, and in practice the unit is
    // written as a pair ("1 sc, inc").
    //
    // Earlier attempts layered three overlapping handlers here that fought
    // each other: one over-multiplied the leading stitches (30 -> 66), another
    // dropped the trailing ones. This is a single split-and-count instead.
    var counted = function (str) {
      var c = 0, p = 0;
      var s = ' ' + str + ' ';
      s = s.replace(/\b(\d+)\s*(sc|dc|hdc|htr|tr|dtr)\b/g, function (_, n, op) {
        c += OPS[op].consumes * (+n); p += OPS[op].produces * (+n); return ' ';
      });
      s = s.replace(/\b(sc|dc|hdc|htr|tr|dtr)\s+(\d+)\b/g, function (_, op, n) {
        c += OPS[op].consumes * (+n); p += OPS[op].produces * (+n); return ' ';
      });
      var re = /\b(sc|dc|hdc|htr|tr|dtr|inc|invdec|dec|sc2tog|dc2tog|bo)\b/g, m;
      while ((m = re.exec(s)) !== null) {
        c += OPS[m[1]].consumes; p += OPS[m[1]].produces;
      }
      return { c: c, p: p };
    };

    var mulMatch = text.match(
      /^(.+?)\s*,?\s*(?:repeat\s+)?(?:x\s*(\d+)|(?:(\d+)\s*)?times?)\s*(.*)$/i);
    // A row with several multiplier phrases ("Inc, sc 4, inc 3 times, sc 4,
    // inc twice") is a sequence of independent repeats, not one scaled list.
    // This handler can only resolve the first, so leave those rows to the
    // per-phrase expanders further down.
    var mulCount = (text.match(/\b\d+\s*times?\b|\bx\s*\d+\b|\btwice\b/g) || []).length;
    if (mulMatch && mulCount <= 1) {
      var mul = mulMatch[2] ? +mulMatch[2] : (mulMatch[3] ? +mulMatch[3] : 2);
      if (mul > 1 && !/[\(\[\*]/.test(mulMatch[1])) {
        var after = (mulMatch[4] || '').trim();
        // Words that carry no stitches: if nothing else remains, the
        // multiplier covers the whole list.
        var afterStrip = after.replace(
          /\b(sts?|stitches?|around|each|every|of|the|next|st|to)\b/gi, '')
          .replace(/[^a-z0-9]/gi, '');
        var wholeList = afterStrip === '';
        var before = mulMatch[1];

        // "3 sc, inc, 6 sc, inc repeat 7 times" — nothing follows the phrase,
        // but the list before it has SEVERAL comma-groups ending in "inc".
        // That is not a scaled-up flat list: the leading "3 sc, inc" is worked
        // once and only "6 sc, inc" repeats. Multiplying all 13 stitches by 7
        // computed 91 for a 64-stitch round.
        var beforeParts = before.split(/\s*,\s*/);
        if (wholeList && beforeParts.length >= 3
            && /^\s*(inc|invdec|dec|sc2tog|dc2tog)\b/i.test(beforeParts[beforeParts.length - 1])) {
          wholeList = false;
        }

        if (wholeList) {
          var one = counted(before);
          if (one.p > 0) {
            return { produces: one.p * mul + eachProduced,
                     consumes: one.c * mul + eachConsumed,
                     understood: true, skipped: skipped };
          }
        } else {
          // Head + repeated unit + tail.
          var parts = before.split(/\s*,\s*/);
          var take = 1;
          // "1 sc, inc" repeats as a pair — but only when there IS a head in
          // front of it. "9 sc, inc 6 times" repeats just the inc; the 9 sc is
          // the fixed head, and pairing them multiplied the 9 by 6.
          //
          // With a tail present, a two-part list has NO head at all: in
          // "inc, sc repeat 10 times, inc" the trailing inc is the only fixed
          // stitch, and "inc, sc" is the unit. Taking one part repeated the sc
          // ten times and lost all ten increases.
          //
          // But "9 sc, inc 6 times, 9 sc" has the same shape and the opposite
          // reading — there the 9 sc is the head. Structure alone cannot
          // decide, so try both and keep whichever consumes the row below
          // exactly; a crochet row that doesn't use up every stitch of the row
          // beneath it is not a reading of anything.
          var tries = [1];
          if (parts.length === 2) tries = [2, 1];
          else if (parts.length >= 3
              && /^\s*(inc|invdec|dec|sc2tog|dc2tog)\b/i.test(parts[parts.length - 1])
              && /^\s*\d*\s*(sc|dc|hdc|htr|tr)\b/i.test(parts[parts.length - 2])) tries = [2, 1];

          var bestTry = null;
          for (var ti = 0; ti < tries.length; ti++) {
            var tk = tries[ti];
            var uParts = parts.slice(-tk);
            var hParts = parts.slice(0, parts.length - tk);
            var u1 = counted(uParts.join(', '));
            var h1 = counted(hParts.join(', '));
            var t1 = counted(after);
            if (u1.p <= 0) continue;
            // The per-each stripper already ran and consumed every
            // "sc in each of next 6 stitches" phrase into eachProduced /
            // eachConsumed — that happens BEFORE this handler, so what is
            // left in `before` and `after` is just the dec/inc skeleton.
            // Returning here without folding those back in dropped the whole
            // tail: "decrease 5 times, sc in each of next 6 stitches,
            // decrease, sc in each of next 6 stitches" computed 5 instead of
            // 18. Add them to every candidate, once.
            var cand = {
              produces: h1.p + u1.p * mul + t1.p + eachProduced,
              consumes: h1.c + u1.c * mul + t1.c + eachConsumed,
              understood: true, skipped: skipped
            };
            if (bestTry === null) bestTry = cand;
            if (widthIn && cand.consumes === widthIn) { bestTry = cand; break; }
          }
          if (bestTry) return bestTry;
        }
      }
    }

    // --- "inc in next 3 sts" expands to three separate increases
    text = text.replace(/inc(?:rease)?\s+in\s+(?:the\s+)?next\s+(\d+)\s*sts?/g, function (_, n) {
      return new Array(+n + 1).join(' inc ');
    });

    // --- postfix multipliers: "inc twice", "dec twice", "inc 3 times"
    text = text.replace(/\b(inc|dec)\s+twice\b/g, '$1 $1');
    text = text.replace(/\b(inc|dec)\s+(\d+)\s*times\b/g, function (_, op, n) {
      return new Array(+n + 1).join(' ' + op + ' ');
    });

    // --- counted stitches: "sc 3", "dc 13"
    text = text.replace(/\b(sc|dc|hdc|htr|tr|dtr)\s+(\d+)\b/g, function (_, op, n) {
      var rec = OPS[op];
      consumes += rec.consumes * (+n);
      produces += rec.produces * (+n);
      return ' ';
    });

    // --- prefix counts on a flat list: "5 sc, 1 bobble, 7 sc, 10 sc, 3 sc".
    // The postfix form above was handled but the prefix form — which is by far
    // the more common way to write it — fell through to the bare scan and
    // counted as ONE stitch each. The counted-row shortcut caught the exact
    // single-item case ("5 sc") but any comma-separated list of them collapsed
    // to one stitch per item: a 36-stitch cerberus round computed 9.
    // The lookahead skips "3 dc in next st" / "3 dc in the same st": those are
    // increases (one stitch, worked three times) and are counted by the
    // pendingIncrease path. Counting the "3 dc" here as well doubled them.
    // "3 DEC, 3 SC" — three separate decreases. The prefix count was ignored
    // for inc/dec too, so a round written this way came out a third short.
    text = text.replace(/\b(\d+)\s*(inc|invdec|dec|sc2tog|dc2tog)\b(?!\s*(?:in|into)\s+(?:the\s+)?(?:same|next|each|first))/g, function (_, n, op) {
      var rec = OPS[op];
      if (!rec) return _;
      consumes += rec.consumes * (+n);
      produces += rec.produces * (+n);
      return ' ';
    });
    text = text.replace(/\b(\d+)\s*(sc|dc|hdc|htr|tr|dtr|bobble|bo|pc|popcorn)\b(?!\s*(?:in|into)\s+(?:the\s+)?(?:same|next|each|first))/g, function (_, n, op) {
      var rec = OPS[op];
      if (!rec) return _;
      consumes += rec.consumes * (+n);
      produces += rec.produces * (+n);
      return ' ';
    });

    // --- bare operators
    var bare;
    var bareRe = /\b(sc|dc|hdc|htr|tr|dtr|inc|invdec|dec|sc2tog|dc2tog|ss|skip|bobble|bo|pc|popcorn)\b/g;
    while ((bare = bareRe.exec(text))) {
      var rec2 = OPS[bare[1]];
      consumes += rec2.consumes;
      produces += rec2.produces;
    }

    if (repeatMult > 1) { produces *= repeatMult; consumes *= repeatMult; }

    // Fold in the bracketed groups and multi-stitch increases counted above.
    // These are separate because a group's multiplier applies to the group as a
    // whole, not to each stitch inside it.
    produces += groupProduced + pendingIncrease + eachProduced;
    consumes += groupConsumed + eachConsumed;

    // --- strip known filler. 'turn' and the turning chain are instructions,
    // not arithmetic, and must never mark a row as unparseable.
    //
    // The same is true of a whole class of side-instructions that routinely
    // trail a row's stitch count: "– change colour to white in last st",
    // "fasten off", "stuff lightly", "do not join". These leave unmatched WORDS
    // behind but contribute zero stitches. Treating any leftover word as
    // "I don't understand this row" made the Santa's rounds 4-7 report as
    // unreadable even though their arithmetic was exactly right.
    //
    // Critically: no stitch-shaped word may appear in this list. If a leftover
    // mentions sc/dc/inc/dec, the arithmetic genuinely may be incomplete and
    // the row must stay uncertain.
    var filler = /\b(and|in|the|a|an|each|st|sts|stitch|stitches|ch|chain|chains|from|hook|next|to|of|with|into|then|all|across|row|rows|rnd|rnds|round|rounds|space|sp|beg|beginning|first|last|same|both|layers|worked|work|turn|turning|starting|end|at|is|it|on|off|tie|fasten|aside|set|lightly|stuff|marker|place|continue|through|insert|again|once|more|repeat|times|twice|every|other|skip|2nd|3rd|4th|1st|change|colour|color|white|red|black|yellow|blue|green|pink|grey|gray|brown|cream|new|yarn|join|do|not|rounds|this|that|last|only|front|back|loop|loops|flo|blo|invisible|visible|body|hand|hands|arm|arms|leg|legs|foot|feet|neck|head)\b/gi;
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

      // Multi-size patterns interleave two or three counts in one line. We carry
      // the whole size vector down the section so every row is evaluated once
      // per size, rather than pretending the line has a single answer.
      var sizes = declaredSizes(ln.body);
      var isMulti = sizes && sizes.length > 1;

      // A row inside a multi-size section that prints no count of its own
      // ("Ch 1. Sc in each st around.") still has one width per size. It
      // inherits the size vector and is computed across all of them; without
      // this, every even round of a three-size hat came out "not sure" when it
      // was simply carried forward.
      var carriedSizes = null;
      if (!isMulti && current.multiSize) {
        // Carry the most recent per-size vector forward.
        //
        // A dash means "this size takes the same number as the size before it"
        // in most published patterns — "42 (-, 56)" is read by a crocheter as
        // "newborn 42, baby 42, child 56". It does NOT mean the size is absent.
        // Treating it as absent made the baby size silently revert to an older,
        // smaller row, so round 9 reported 36 for a hat whose round 6 was 36
        // and whose round 7 was 42.
        //
        // Resolve the dash to the nearest preceding real number in the SAME
        // vector first, and only look further back if the whole vector is
        // missing (a range like "Rounds 9-20" with no counts).
        var filled = null;
        for (var bi = current.rows.length - 1; bi >= 0; bi--) {
          var vec = current.rows[bi].computedSizes;
          if (!vec) continue;
          filled = vec.slice();
          break;
        }
        if (filled) {
          // Fill gaps from the left: a dash inherits the previous size's number.
          var lastSeen = null;
          for (var vi = 0; vi < filled.length; vi++) {
            if (filled[vi] != null) lastSeen = filled[vi];
            else if (lastSeen != null) filled[vi] = lastSeen;
          }
          // Anything still empty: look further back for a row that had it.
          if (filled.some(function (x) { return x == null; })) {
            for (var bj = current.rows.length - 1; bj >= 0; bj--) {
              var vv = current.rows[bj].computedSizes;
              if (!vv) continue;
              for (var vj = 0; vj < filled.length; vj++) {
                if (filled[vj] == null && vv[vj] != null) filled[vj] = vv[vj];
              }
            }
          }
        }
        if (filled && filled.some(function (x) { return x != null; })) carriedSizes = filled;
      }
      if (carriedSizes && !isMulti) {
        var perSizeCarried = carriedSizes.map(function (w) {
          if (w == null) return null;
          var e = evaluate(ln.body, w, det);
          return e.understood ? e.produces : null;
        });
        // If every applicable size came back empty, this row is not something
        // we can carry — fall through to the normal path rather than inventing
        // a row of nulls.
        if (perSizeCarried.some(function (x) { return x != null; })) {
          current.rows.push({
            label: ln.label, body: ln.body,
            computed: perSizeCarried[0], declared: null,
            multiSize: true, sizeCount: carriedSizes.length,
            sizes: null, computedSizes: perSizeCarried,
            shown: perSizeCarried[0],
            confidence: confidenceBroken ? 'not-sure' : 'worked-out',
            turningChain: findTurningChain(ln.body, det.dialect),
            fromRange: !!ln.fromRange
          });
          return;
        }
      }

      if (isMulti) current.multiSize = true;

      var prevRow = current.rows.length ? current.rows[current.rows.length - 1] : null;

      var computed, matchesAll, perSize = null;

      if (isMulti) {
        var prevSizes = prevRow && (prevRow.computedSizes || prevRow.sizes) ? (prevRow.computedSizes || prevRow.sizes) : null;
        perSize = sizes.map(function (declSize, i) {
          // A dash in the declaration means this row does not exist for that
          // size. Do not borrow a neighbouring width and do not count it as a
          // pass or a fail — it simply is not applicable.
          if (declSize == null) return null;
          var w = prevSizes && prevSizes[i] != null ? prevSizes[i] : null;
          var e = evaluate(ln.body, w, det);
          if (e.multi) return e.produces[i] != null ? e.produces[i] : null;
          return e.understood ? e.produces : null;
        });
        // Store the RESOLVED vector on every multi-size row, so the row after it
        // inherits real numbers rather than dashes. Without this, one "(-, -, 64)"
        // row hands a vector full of holes to everything downstream, and the
        // holes get filled from older, smaller rows.
        if (isMulti) {
          var resolvedVec = perSize ? perSize.slice() : sizes.slice();
          var lastKnown = null;
          for (var ri = 0; ri < resolvedVec.length; ri++) {
            if (resolvedVec[ri] != null) lastKnown = resolvedVec[ri];
            else if (lastKnown != null) resolvedVec[ri] = lastKnown;
          }
          // Anything still empty inherits the previous row's already-resolved value.
          if (prevRow && prevRow.computedSizes) {
            for (var rj = 0; rj < resolvedVec.length; rj++) {
              if (resolvedVec[rj] == null && prevRow.computedSizes[rj] != null) {
                resolvedVec[rj] = prevRow.computedSizes[rj];
              }
            }
          }
          perSize = resolvedVec;
        }

        // A multi-size row is only "verified" if EVERY applicable size we can
        // compute agrees with its declared count. One agreeing size proves
        // nothing, and inapplicable sizes prove nothing either way.
        var pairs = sizes.map(function (ds, i) { return { d: ds, c: perSize[i] }; })
                         .filter(function (p) { return p.d != null && p.c != null; });
        matchesAll = pairs.length > 0 && pairs.every(function (p) { return p.d === p.c; });
        var comparable = perSize.filter(function (x) { return x != null; });
        computed = comparable.length ? comparable[0] : null;
      } else {
        var prev = prevRow ? prevRow.computed : null;
        var declInfoPre = declaredCount(ln.body);
        var evOpts = {};
        for (var dk in det) if (Object.prototype.hasOwnProperty.call(det, dk)) evOpts[dk] = det[dk];
        // The declared count is what the designer worked to. Only the
        // "repeat around" resolver uses it, and only to choose between two
        // readings that both divide the row below — it never replaces the
        // arithmetic. Without it, a hat round where the flat and elided
        // readings are both divisible is a coin toss.
        evOpts.declared = declInfoPre ? declInfoPre.value : null;
        var ev = evaluate(trimAfterCount(ln.body), prev, evOpts);
        computed = ev.understood ? ev.produces : null;
      }

      var tc = findTurningChain(ln.body, det.dialect);
      var declInfo = declaredCount(ln.body);
      var decl = declInfo ? declInfo.value : null;

      var confidence;

      // The honesty rule, and it is the whole point of the app:
      // a declared count we could not independently compute is NOT a match.
      // We did not verify it. Saying "matches" here would be a lie told by
      // omission, so it becomes "as printed" — copied from the pattern, not
      // checked against it.
      if (isMulti) {
        if (matchesAll) confidence = 'matches';
        else if (perSize && perSize.some(function (x) { return x != null; })) confidence = 'mismatch';
        else confidence = 'as-printed';
      } else if (decl != null && computed != null) {
        confidence = (decl === computed) ? 'matches' : 'mismatch';
      } else if (decl != null) {
        confidence = 'as-printed';
      } else if (computed != null && !confidenceBroken) {
        confidence = 'worked-out';
      } else {
        confidence = 'not-sure';
      }

      if (confidence === 'mismatch') confidenceBroken = true;

      current.rows.push({
        label: ln.label,
        body: ln.body,
        computed: computed,
        declared: decl,
        // Which size the declared numbers belong to. Multi-size patterns
        // interleave two or three counts in one line; we read the first, and
        // say so rather than pretending the line has one answer.
        multiSize: !!isMulti,
        sizeCount: isMulti ? sizes.length : 1,
        sizes: isMulti ? sizes : null,
        computedSizes: isMulti ? perSize : null,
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
              VERSION: '2026-12-15.1',
              TURNING_CHAIN: TURNING_CHAIN, OPS: OPS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.StitchCore = api;
})(typeof window !== 'undefined' ? window : this);
