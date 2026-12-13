// Screenshots of every main page at 390px (iPhone 14) and 1440px desktop, plus 320 and 768 for the landing page.
const { chromium } = require('/workspace/hackathons/breakit/shotkit/node_modules/playwright-core');
const nacl = require('tweetnacl'); const bs58 = require('bs58').default || require('bs58');
const BASE = process.env.BASE || 'http://localhost:3000';
const out = process.env.OUT || '/workspace/hackathons/bibles/midrate/shots/';
require('fs').mkdirSync(out, { recursive: true });
async function session() {
  const kp = nacl.sign.keyPair(); const wallet = bs58.encode(kp.publicKey);
  const H = { origin: BASE, 'content-type': 'application/json' };
  const n = await (await fetch(BASE + '/api/auth/nonce', { method: 'POST', headers: H, body: JSON.stringify({ wallet }) })).json();
  const sig = bs58.encode(nacl.sign.detached(new TextEncoder().encode(n.message), kp.secretKey));
  const r = await fetch(BASE + '/api/auth/verify', { method: 'POST', headers: H, body: JSON.stringify({ nonce: n.nonce, signature: sig }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  await fetch(BASE + '/api/alerts', { method: 'POST', headers: { ...H, cookie }, body: JSON.stringify({ pair: 'eur', thresholdBps: 10, sizeUsd: 2000 }) });
  await fetch(BASE + '/api/alerts', { method: 'POST', headers: { ...H, cookie }, body: JSON.stringify({ pair: 'mxn', thresholdBps: 50, sizeUsd: 5000 }) });
  return cookie.split('=')[1];
}
(async () => {
  const token = await session();
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const jobs = [];
  for (const r of ['landing', 'swap', 'rates', 'alerts', 'history']) { jobs.push([r, 'iphone14', 390, 844]); jobs.push([r, 'desktop', 1440, 900]); }
  jobs.push(['landing', 'w320', 320, 700], ['landing', 'tablet768', 768, 1024], ['swap', 'w320', 320, 700]);
  const report = [];
  for (const [r, n, w, h] of jobs) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: w < 800 });
    if (r === 'alerts' || r === 'history') await ctx.addCookies([{ name: 'mr_session', value: token, url: BASE }]);
    const p = await ctx.newPage();
    const errs = []; p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', e => errs.push(String(e)));
    await p.goto(BASE + (r === 'landing' ? '/' : '/' + r), { waitUntil: 'networkidle', timeout: 120000 });
    await p.waitForTimeout(r === 'swap' ? 9000 : 3500);
    const H = await p.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < H; y += Math.round(h * 0.6)) { await p.evaluate(y => window.scrollTo(0, y), y); await p.waitForTimeout(350); }
    await p.waitForTimeout(1200); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(600);
    const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const name = r + '-' + n;
    await p.screenshot({ path: out + name + '.png', fullPage: true });
    if (n === 'iphone14' || n === 'desktop') await p.screenshot({ path: out + name + '-fold.png' });
    report.push(name + ' overflowX=' + ov + (errs.length ? ' ERR ' + errs.slice(0, 3).join(' | ').slice(0, 300) : ''));
    await ctx.close();
  }
  await b.close();
  console.log(report.join('\n'));
})();
