const { chromium } = require('/tmp/pwtest/node_modules/playwright-core');

(async () => {
  const browser = await chromium.launch({
    executablePath: '/home/edd/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome',
    args: ['--no-sandbox', '--disable-gpu']
  });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));

  await page.goto('http://localhost:8099/index.html', { waitUntil: 'networkidle' });
  await page.click('.go');
  await page.waitForTimeout(700);

  const intro = await page.evaluate(() => {
    const v = document.querySelector('.verdict');
    const figs = [...document.querySelectorAll('.fig-head h3')].map(h => h.textContent);
    const svgs = document.querySelectorAll('.canvas svg').length;
    const rows = document.querySelectorAll('tbody tr').length;
    const radios = document.querySelectorAll('input[type=radio]').length;
    const pill = document.getElementById('dialectText').textContent + ' / ' + document.getElementById('dialectEv').textContent;
    return { verdict: v && v.innerText, figs, svgs, rows, radios, pill };
  });
  console.log('--- initial ---');
  console.log(JSON.stringify(intro, null, 1));

  await page.screenshot({ path: 'shot-1-initial.png', fullPage: true });

  // Switch the second section (beard) to "worked in the round"
  await page.evaluate(() => {
    const r = [...document.querySelectorAll('input[type=radio]')]
      .find(x => x.name === 'shape-1' && x.value === 'round');
    if (r) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); }
  });
  await page.waitForTimeout(500);

  const after = await page.evaluate(() => {
    const slots = [...document.querySelectorAll('[id^=figslot-]')];
    return slots.map(s => ({
      id: s.id,
      svgs: s.querySelectorAll('svg').length,
      ellipses: s.querySelectorAll('ellipse').length,
      captions: [...s.querySelectorAll('.cap')].map(c => c.textContent.trim().slice(0, 60))
    }));
  });
  console.log('--- after switching section 1 to round ---');
  console.log(JSON.stringify(after, null, 1));

  await page.screenshot({ path: 'shot-2-round.png', fullPage: true });

  // Check nothing overflows horizontally
  const overflow = await page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    const bad = [];
    document.querySelectorAll('*').forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.right > w + 1 || r.left < -1)) {
        bad.push(el.tagName + '.' + (el.className || '') + ' right=' + Math.round(r.right));
      }
    });
    return { viewport: w, scrollWidth: document.documentElement.scrollWidth, overflowing: bad.slice(0, 8) };
  });
  console.log('--- overflow ---');
  console.log(JSON.stringify(overflow, null, 1));

  // Break a count and confirm the error surfaces
  await page.fill('#pattern', `Row 1: ch 8, sc in each ch (7 sts), ch 1, turn.
Row 2: Inc twice, sc 3, inc twice (11 sts), ch 1, turn.
Row 3: Inc, sc 15, inc (18 sts), ch 1, turn.`);
  await page.waitForTimeout(900);
  const broken = await page.evaluate(() => ({
    verdict: document.querySelector('.verdict') && document.querySelector('.verdict').innerText,
    flagged: [...document.querySelectorAll('tbody tr.unsure, .state.mismatch')]
      .map(t => t.innerText.replace(/\s+/g, ' ').trim())
  }));
  console.log('--- broken pattern ---');
  console.log(JSON.stringify(broken, null, 1));
  await page.screenshot({ path: 'shot-3-broken.png', fullPage: true });

  console.log('--- console errors ---');
  console.log(errors.length ? errors.join('\n') : 'none');

  await browser.close();
})();
