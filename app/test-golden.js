#!/usr/bin/env node
/* Run the real parser over every golden file and report honestly. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const dir = path.join(__dirname, '..', 'golden');
const corePath = path.join(__dirname, '..', 'app', 'core.js');

const sandbox = { console };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(corePath, 'utf8'), sandbox);
const SC = vm.runInContext('StitchCore', sandbox);
if (!SC) { console.error('StitchCore not exported'); process.exit(1); }

const files = fs.readdirSync(dir).filter(f => f.endsWith('.txt')).sort();
let grand = { rows: 0, verified: 0, printed: 0, unsure: 0 };

for (const f of files) {
  const text = fs.readFileSync(path.join(dir, f), 'utf8');
  const det = SC.detectDialect(text);
  const res = SC.analyse(text, det.dialect);

  const c = { matches: 0, 'worked-out': 0, 'as-printed': 0, 'not-sure': 0, mismatch: 0 };
  const problems = [];
  let total = 0;

  for (const sec of res.sections) {
    for (const r of sec.rows) {
      total++;
      c[r.confidence] = (c[r.confidence] || 0) + 1;
      if (r.confidence === 'not-sure' || r.confidence === 'as-printed' ||
          r.confidence === 'mismatch') {
        problems.push(`   ${sec.name} / ${r.label}: ${r.confidence} declared=${r.declared} computed=${r.computed}`);
      }
    }
  }

  const verified = c.matches + c['worked-out'];
  console.log(`\n${'='.repeat(72)}`);
  console.log(f);
  console.log(`  dialect=${det.dialect} score=${det.score} ambiguous=${det.ambiguous}`);
  console.log(`  sections=${res.sections.length} rows=${total}`);
  console.log(`  MATCHES=${c.matches}  WORKED-OUT=${c['worked-out']}  AS-PRINTED=${c['as-printed']}  NOT-SURE=${c['not-sure']}  MISMATCH=${c.mismatch}`);
  console.log(`  verified ${verified}/${total} (${total ? Math.round(verified / total * 100) : 0}%)`);
  if (problems.length) {
    console.log(`  unverified (${problems.length}):`);
    problems.slice(0, 18).forEach(p => console.log(p));
    if (problems.length > 18) console.log(`   ... ${problems.length - 18} more`);
  }
  grand.rows += total;
  grand.verified += verified;
  grand.printed += c['as-printed'];
  grand.unsure += c['not-sure'];
}

console.log(`\n${'='.repeat(72)}`);
console.log(`TOTAL across ${files.length} real patterns: ${grand.verified}/${grand.rows} rows verified ` +
  `(${Math.round(grand.verified / grand.rows * 100)}%), ${grand.printed} as-printed, ${grand.unsure} not-sure`);
