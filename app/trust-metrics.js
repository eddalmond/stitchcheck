#!/usr/bin/env node
/* Trust metrics — the two numbers that decide whether a crocheter keeps using this.
 *
 * Row coverage (what I measured before) answers "how much did you check?".
 * That is not the question Emma has. Hers are:
 *
 *   1. If I go wrong, will it tell me?          -> RECALL
 *   2. If I'm right, will it leave me alone?    -> PRECISION (no false alarms)
 *
 * A tool with 60% coverage and zero false alarms is useful. A tool with 95%
 * coverage that cries wolf once is finished, because she stops believing it.
 *
 * Method: take each real pattern, keep its printed counts, and corrupt copies
 * of it one row at a time. Every corruption must be caught at exactly that row
 * and nowhere else. The clean original must produce zero flags.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const sandbox = { console };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'app', 'core.js'), 'utf8'), sandbox);
const SC = vm.runInContext('StitchCore', sandbox);

const dir = path.join(__dirname, '..', 'golden');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.txt')).sort();

/* --- corrupt one declared count: find the Nth "(... sts)"-ish declaration --- */
function corruptRow(text, rowIndex, delta) {
  const lines = text.split('\n');
  let seen = -1;
  for (let i = 0; i < lines.length; i++) {
    if (!/^\s*[-•*·]?\s*(?:Rows?|Rnds?|Rounds?)\s*\d+/i.test(lines[i])) continue;
    seen++;
    if (seen !== rowIndex) continue;

    // Replace the LAST parenthesised count in the line with count+delta.
    const matches = [...lines[i].matchAll(/\((\d+)(\s*(?:sts?|stitches))?\)/g)];
    if (!matches.length) return null;               // no count to corrupt
    const m = matches[matches.length - 1];
    const oldN = +m[1];
    const newN = oldN + delta;
    if (newN <= 0) return null;
    lines[i] = lines[i].slice(0, m.index) + '(' + newN + (m[2] || '') + ')' + lines[i].slice(m.index + m[0].length);
    return { text: lines.join('\n'), row: seen, from: oldN, to: newN };
  }
  return null;
}

function flags(text, dialect) {
  const res = SC.analyse(text, dialect);
  const out = [];
  res.sections.forEach(sec => sec.rows.forEach(r => {
    if (r.confidence === 'mismatch') out.push({ label: r.label, body: r.body });
  }));
  return out;
}

let totalTrials = 0, caught = 0, caughtAtRightRow = 0, falseAlarms = 0, cleanRows = 0;
const misses = [];

for (const f of files) {
  const text = fs.readFileSync(path.join(dir, f), 'utf8');
  const det = SC.detectDialect(text);

  // Precision: the unmodified pattern must not flag anything.
  const cleanFlags = flags(text, det.dialect);
  if (cleanFlags.length) {
    falseAlarms += cleanFlags.length;
    console.log(`${f}: ${cleanFlags.length} FALSE ALARM(S) on the correct pattern:`);
    cleanFlags.slice(0, 5).forEach(fl => console.log(`   ! ${fl.body.slice(0, 70)}`));
  }

  const rowCount = (text.match(/^\s*[-•*·]?\s*(?:Rows?|Rnds?|Rounds?)\s*\d+/gim) || []).length;
  cleanRows += rowCount;

  // Recall: corrupt each row in turn, +1 and -1.
  let fCaught = 0, fTrials = 0;
  for (let r = 0; r < rowCount; r++) {
    for (const delta of [1, -1]) {
      const c = corruptRow(text, r, delta);
      if (!c) continue;
      fTrials++; totalTrials++;
      const fl = flags(c.text, det.dialect);
      if (fl.length) {
        fCaught++; caught++;
        if (fl.length === 1) caughtAtRightRow++;
      } else {
        misses.push({ file: f, row: r + 1, from: c.from, to: c.to });
      }
    }
  }
  console.log(`${f.padEnd(32)} recall ${fCaught}/${fTrials}  ${fTrials ? (fCaught / fTrials * 100).toFixed(0) : '-'}%`);
}

console.log(`\n${'='.repeat(64)}`);
console.log(`FALSE ALARMS on correct patterns: ${falseAlarms === 0 ? 'NONE ✓' : falseAlarms}`);
console.log(`Corrupted-row detection (RECALL): ${caught}/${totalTrials} = ${(caught / totalTrials * 100).toFixed(1)}%`);
console.log(`  of which flagged exactly one row (no collateral): ${caughtAtRightRow}/${caught}`);
if (misses.length) {
  console.log(`\nMISSED (a wrong count that went unflagged — the dangerous kind):`);
  const byFile = {};
  misses.forEach(m => { byFile[m.file] = (byFile[m.file] || 0) + 1; });
  Object.entries(byFile).forEach(([f, n]) => console.log(`  ${f}: ${n} missed`));
  misses.slice(0, 12).forEach(m => console.log(`   - row ${m.row}: declared ${m.from} -> ${m.to} not caught`));
}
