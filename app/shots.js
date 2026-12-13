const { chromium } = require('/tmp/pwtest/node_modules/playwright-core');

(async () => {
  const b = await chromium.launch({
    executablePath: '/home/edd/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome',
    args: ['--no-sandbox', '--disable-gpu']
  });
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await p.goto('http://localhost:8099/index.html', { waitUntil: 'networkidle' });
  await p.click('.go');
  await p.waitForTimeout(800);

  // 1. top of page
  await p.screenshot({ path: 'seg-1-hero.png' });

  // 2. scroll to the first figure
  await p.evaluate(() => document.getElementById('figslot-0').scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(350);
  await p.screenshot({ path: 'seg-2-figure.png' });

  // 3. the selector + second figure, switched to round
  await p.evaluate(() => {
    const r = [...document.querySelectorAll('input[type=radio]')]
      .find(x => x.name === 'shape-1' && x.value === 'round');
    r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await p.waitForTimeout(400);
  await p.evaluate(() => document.getElementById('figslot-1').scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(300);
  await p.screenshot({ path: 'seg-3-round.png' });

  // 4. counts table
  await p.evaluate(() => document.querySelector('.counts').scrollIntoView({ block: 'start' }));
  await p.waitForTimeout(300);
  await p.screenshot({ path: 'seg-4-counts.png' });

  // report measured type sizes and tap targets
  const audit = await p.evaluate(() => {
    const px = el => parseFloat(getComputedStyle(el).fontSize);
    const r = el => el.getBoundingClientRect();
    const btns = [...document.querySelectorAll('button, input[type=radio], .opt')]
      .map(el => ({ t: el.tagName + (el.className ? '.' + el.className : ''), h: Math.round(r(el).height), w: Math.round(r(el).width) }));
    return {
      bodyFont: px(document.body),
      taFont: px(document.querySelector('textarea')),
      buttonH: Math.round(r(document.querySelector('.go')).height),
      h2: px(document.querySelector('.verdict h2')),
      tdNum: px(document.querySelector('td.n')),
      smallTargets: btns.filter(x => x.h > 0 && x.h < 44),
      totalInteractive: btns.length
    };
  });
  console.log(JSON.stringify(audit, null, 1));
  await b.close();
})();
