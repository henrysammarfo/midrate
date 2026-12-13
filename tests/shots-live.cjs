const { chromium } = require('/workspace/hackathons/breakit/shotkit/node_modules/playwright-core');
const BASE = 'https://midrate-ds38.netlify.app';
const out = '/workspace/hackathons/bibles/midrate/shots/live/';
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const report = [];
  for (const r of ['landing', 'swap', 'rates', 'alerts', 'history']) for (const [n, w, h] of [['iphone14', 390, 844], ['desktop', 1440, 900]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: w < 800, userAgent: w < 800 ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' : undefined });
    const p = await ctx.newPage();
    const errs = []; p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', e => errs.push(String(e)));
    const t0 = Date.now();
    await p.goto(BASE + (r === 'landing' ? '/' : '/' + r), { waitUntil: 'networkidle', timeout: 120000 });
    await p.waitForTimeout(r === 'swap' ? 9000 : 5000);
    const H = await p.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < H; y += Math.round(h * 0.6)) { await p.evaluate(y => window.scrollTo(0, y), y); await p.waitForTimeout(350); }
    await p.waitForTimeout(1200); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(600);
    const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const txt = await p.evaluate(() => document.body.innerText.length);
    const name = r + '-' + n;
    if (r === 'landing' || r === 'swap') { await p.screenshot({ path: out + name + '.png', fullPage: true }); await p.screenshot({ path: out + name + '-fold.png' }); }
    report.push(name + ' overflowX=' + ov + ' textLen=' + txt + ' loadMs=' + (Date.now() - t0) + (errs.length ? ' ERR ' + errs.slice(0, 3).join(' | ').slice(0, 300) : ' noConsoleErrors'));
    await ctx.close();
  }
  await b.close();
  console.log(report.join('\n'));
})();
