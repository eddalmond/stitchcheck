#!/usr/bin/env node
/* Verify the LIVE deployment on .42 actually works, not just that it returns 200.
   Loads the page over HTTP, types a real pattern in, and reads back what the
   app says. Anything less than this only proves the web server is up. */
const { chromium } = require('/tmp/pwtest/node_modules/playwright-core');

const URL = 'http://192.168.4.42:8100/';

const PATTERN = `Panels (make 2):
Row 1: Ch 22, sc in 2nd ch from hook. (21 sc)
Row 2: Ch 1, turn, sc in each st across. (21 sc)
Row 3: Ch 1, turn, sc in each st across. (21 sc)

Beard:
Round 1: Make a magic ring, 6 sc into the ring. (6 sc)
Round 2: Inc around. (12 sc)
Round 3: (sc, inc) x6. (18 sc)`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/home/edd/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome', args: ['--no-sandbox','--disable-gpu'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));

  await page.goto(URL, { waitUntil: 'networkidle' });

  // Find the paste box and the primary action, whatever they're called.
  const ta = await page.$('textarea');
  if (!ta) { console.log('NO TEXTAREA FOUND'); await browser.close(); process.exit(1); }
  await ta.fill(PATTERN);

  // Click the button that triggers checking.
  const clicked = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')];
    const b = btns.find(x => /check|analyse|analyze|read|look/i.test(x.textContent))
           || btns[0];
    if (b) { b.click(); return b.textContent.trim(); }
    return null;
  });
  await page.waitForTimeout(1200);

  const result = await page.evaluate(() => {
    const txt = document.body.innerText;
    return {
      verdict: (txt.match(/[^\n]*(?:add up|doesn.t add up|flagged|looks good)[^\n]*/i) || [''])[0].trim(),
      matches: (txt.match(/Matches/gi) || []).length,
      workedOut: (txt.match(/Worked out/gi) || []).length,
      asPrinted: (txt.match(/As printed/gi) || []).length,
      notSure: (txt.match(/Not sure/gi) || []).length,
      svgs: document.querySelectorAll('svg').length,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      sample: txt.split('\n').filter(l => l.trim()).slice(0, 14)
    };
  });

  console.log(JSON.stringify({ clicked, ...result, consoleErrors: errors }, null, 2));
  await page.screenshot({ path: '/tmp/stitchcheck-live.png', fullPage: false });
  await browser.close();
})();
