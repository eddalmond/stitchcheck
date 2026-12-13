#!/usr/bin/env node
/* Honest scorecard: what fraction of REAL pattern lines does the parser
   actually turn into a checked number, and where does it still give up?
   Runs against published patterns only — never against anything hand-written. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const sandbox = { console };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'app', 'core.js'), 'utf8'), sandbox);
const SC = vm.runInContext('StitchCore', sandbox);

const dir = path.join(__dirname, '..', 'golden');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.txt')).sort();

let totalRows = 0, totalChecked = 0, totalUnchecked = 0;
const unchecked = [];

for (const f of files) {
  const text = fs.readFileSync(path.join(dir, f), 'utf8');
  const det = SC.detectDialect(text);
  const res = SC.analyse(text, det.dialect);

  let rows = 0, checked = 0;
  for (const sec of res.sections) {
    for (const r of sec.rows) {
      rows++;
      // "Checked" means: we produced a number AND compared it to what the
      // pattern printed. matches/mismatch both count. "as printed" does not —
      // that is us copying, not verifying.
      if (r.confidence === 'matches' || r.confidence === 'mismatch') checked++;
      else unchecked.push({ file: f, label: r.label, conf: r.confidence, body: r.body });
    }
  }
  totalRows += rows; totalChecked += checked; totalUnchecked += rows - checked;
  console.log(`${f.padEnd(32)} ${String(checked).padStart(3)}/${String(rows).padStart(3)} checked  ${(checked / rows * 100).toFixed(0)}%`);
}

console.log(`\n${'='.repeat(60)}`);
console.log(`INDEPENDENTLY CHECKED: ${totalChecked}/${totalRows} rows (${(totalChecked / totalRows * 100).toFixed(1)}%)`);
console.log(`NOT checked: ${totalUnchecked}`);
console.log(`\nWhat we could not check, verbatim:`);
unchecked.forEach(u => console.log(`  [${u.conf}] ${u.file.slice(0,2)} r${u.label}: ${u.body.slice(0, 76)}`));
