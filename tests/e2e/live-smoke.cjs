// Live smoke test: every page at phone and desktop width. Console errors, sideways scroll, and the Netlify badge versus the tab bar.
const { chromium } = require(process.env.PLAYWRIGHT || "/workspace/hackathons/breakit/shotkit/node_modules/playwright-core");
const BASE = process.env.BASE || "https://midrate-ds38.netlify.app";
let fails = 0; const check = (n, ok, i = "") => { console.log((ok ? "PASS " : "FAIL ") + n + (i ? " · " + i : "")); if (!ok) fails++; };
(async () => {
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
  for (const [label, vp, mobile] of [["390px", { width: 390, height: 844 }, true], ["1440px", { width: 1440, height: 900 }, false]]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: mobile ? 3 : 1, isMobile: mobile, hasTouch: mobile });
    for (const path of ["/", "/swap", "/rates", "/alerts", "/history"]) {
      const p = await ctx.newPage(); const errs = [];
      p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
      const t0 = Date.now(); const r = await p.goto(BASE + path, { waitUntil: "networkidle", timeout: 60000 }); await p.waitForTimeout(2500);
      const m = await p.evaluate(() => { const bd = document.querySelector("#nl-badge-frame"); const tb = document.querySelector(".mob-tabs"); const rect = (e) => e ? (({ top, bottom, left, right, width, height }) => ({ top, bottom, left, right, width, height }))(e.getBoundingClientRect()) : null; return { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, badge: rect(bd), tabs: tb && getComputedStyle(tb).display !== "none" ? rect(tb) : null }; });
      let overlap = false; if (m.badge && m.tabs) overlap = !(m.badge.bottom <= m.tabs.top || m.badge.top >= m.tabs.bottom || m.badge.right <= m.tabs.left || m.badge.left >= m.tabs.right);
      check(label + " " + path + " loads, no sideways scroll, no console errors", r.status() === 200 && m.sw <= m.cw && errs.length === 0, "status " + r.status() + " " + (Date.now() - t0) + "ms scrollW " + m.sw + "/" + m.cw + (errs.length ? " errs: " + errs.slice(0, 2).join(" | ") : ""));
      if (mobile) check(label + " " + path + " Netlify badge does not cover the tab bar", !overlap, m.badge ? "badge top " + Math.round(m.badge.top) + " bottom " + Math.round(m.badge.bottom) + " vs tabs top " + Math.round(m.tabs.top) : "no badge on page");
      await p.close();
    }
    await ctx.close();
  }
  await b.close(); console.log(fails ? fails + " smoke check(s) failed" : "All smoke checks passed"); process.exit(fails ? 1 : 0);
})();
