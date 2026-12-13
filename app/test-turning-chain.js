#!/usr/bin/env node
/**
 * Turning-chain regression suite.
 *
 * Every expectation here is derived from the Craft Yarn Council's published
 * guidance, not from what my code happens to do:
 *
 *   "When working Row 3 and all following rows in single crochet, never count
 *    the turning ch-1 as a stitch."
 *   "Unless your pattern tells you otherwise, on all stitches taller than a
 *    single crochet, the turning chain is counted as the first stitch."
 *
 * Getting this wrong in either direction is costly:
 *   - too generous  -> correct constant-width patterns get flagged
 *   - too strict    -> real errors get waved through
 * Both have happened during development. Hence the suite.
 */
const core = require('./core.js');
const fs = require('fs');

let pass = 0, fail = 0;
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  ok ? pass++ : fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) console.log(`        got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`);
}

/* ---------------------------------------------------------- foundation rows */
// Row 1 is where the turning chain genuinely changes the count: the skipped
// chains ARE the first stitch for taller stitches.
check('US sc, ch 31 skip 1 -> 30',
  core.evaluate('ch 31, sc in 2nd ch from hook (30 sts), ch 1, turn.', null, { dialect: 'US' }).produces, 30);
check('US dc, ch 32 skip 2 -> 30',
  core.evaluate('ch 32, dc in 3rd ch from hook (30 sts), ch 3, turn.', null, { dialect: 'US' }).produces, 30);
check('UK htr, ch 32 skip 2 -> 30',
  core.evaluate('ch 32, htr in 3rd ch from hook (30 sts), ch 2, turn.', null, { dialect: 'UK' }).produces, 30);
check('UK tr, ch 32 skip 3 -> 29',
  core.evaluate('ch 32, tr in 4th ch from hook (29 sts), ch 3, turn.', null, { dialect: 'UK' }).produces, 29);

/* ------------------------------------- subsequent rows: width must be stable */
// This was the bug that mattered: "+1 every row" made correct patterns diverge.
const constant = [
  ['US sc', 'US', `Row 1: Ch 31, sc in 2nd ch from hook (30 sts), ch 1, turn.
Row 2: Sc in each st across (30 sts), ch 1, turn.
Row 3: Sc in each st across (30 sts), ch 1, turn.`, [30, 30, 30]],
  ['US dc', 'US', `Row 1: Ch 32, dc in 3rd ch from hook (30 sts), ch 3, turn.
Row 2: Dc in each st across (30 sts), ch 3, turn.
Row 3: Dc in each st across (30 sts), ch 3, turn.`, [30, 30, 30]],
  ['UK dc', 'UK', `Row 1: Ch 31, dc in 2nd ch from hook (30 sts), ch 1, turn.
Row 2: Dc in each st across (30 sts), ch 1, turn.
Row 3: Dc in each st across (30 sts), ch 1, turn.`, [30, 30, 30]],
  ['UK htr', 'UK', `Row 1: Ch 32, htr in 3rd ch from hook (30 sts), ch 2, turn.
Row 2: Htr in each st across (30 sts), ch 2, turn.
Row 3: Htr in each st across (30 sts), ch 2, turn.`, [30, 30, 30]]
];

for (const [name, dialect, pat, widths] of constant) {
  const r = core.analyse(pat, { dialect });
  check(`${name}: constant width stays constant`, r.sections[0].rows.map(x => x.computed), widths);
  check(`${name}: no false positives`, r.sections[0].rows.filter(x => x.confidence !== 'matches').length, 0);
}

/* --------------------------------------------------- errors still get caught */
check('declared one too many is caught',
  core.analyse(`Row 1: Ch 32, dc in 3rd ch from hook (30 sts), ch 3, turn.
Row 2: Dc in each st across (31 sts), ch 3, turn.`, { dialect: 'US' }).sections[0].rows[1].confidence,
  'mismatch');

check('declared one too few is caught',
  core.analyse(`Row 1: Ch 32, dc in 3rd ch from hook (30 sts), ch 3, turn.
Row 2: Dc in each st across (29 sts), ch 3, turn.`, { dialect: 'US' }).sections[0].rows[1].confidence,
  'mismatch');

/* -------------------------------------- turning-chain consistency detection */
const tc = [
  ['US ch1 before sc is consistent',  'US', 'ch 1, turn, sc across',  true],
  ['US ch3 before dc is consistent',  'US', 'ch 3, turn, dc across',  true],
  ['US ch2 before dc is flagged',     'US', 'ch 2, turn, dc across',  false],
  ['US ch2 before hdc is consistent', 'US', 'ch 2, turn, hdc across', true],
  ['UK ch1 before dc is consistent',  'UK', 'ch 1, turn, dc across',  true],
  ['UK ch2 before htr is consistent', 'UK', 'ch 2, turn, htr across', true],
  ['UK ch3 before tr is consistent',  'UK', 'ch 3, turn, tr across',  true]
];
for (const [name, dialect, body, expected] of tc) {
  check(name, core.findTurningChain(body, dialect).consistent, expected);
}

/* ------------------------------------------- Emma's real pattern, unchanged */
const md = fs.readFileSync('../docs/sample-pattern-01.md', 'utf8');
const s = md.indexOf('```\n', md.indexOf('## Verbatim'));
const pattern = md.slice(md.indexOf('\n', s) + 1, md.indexOf('```', md.indexOf('\n', s) + 1));
const real = core.analyse(pattern);
const allRows = real.sections.flatMap(x => x.rows);
check("Emma's pattern: still 36 rows", allRows.length, 36);
check("Emma's pattern: all computed counts agree with declared",
  allRows.filter(r => r.declared == null || r.computed === r.declared).length, 36);
check("Emma's pattern: no rows flagged",
  allRows.filter(r => r.confidence === 'mismatch' || r.confidence === 'not-sure').length, 0);
check("Emma's pattern: turning chain read as non-counting sc",
  allRows[1].turningChain.counts, false);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
