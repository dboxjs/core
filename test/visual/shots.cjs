// Before/after gallery: every case, drawn by dbox 0.1.9 and by this build,
// light and dark, at 1280 and 390 px. Writes PNGs and a summary.json.
//   node test/visual/shots.cjs <outDir> [case,case...] [--light-only] [--desktop-only]
// Needs the gallery server (node test/visual/serve.cjs) on PORT (8766).
const { chromium } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const out = path.resolve(process.argv[2] || 'visual-out');
const only = (process.argv[3] && !process.argv[3].startsWith('--')) ? process.argv[3].split(',') : null;
const lightOnly = process.argv.includes('--light-only');
const desktopOnly = process.argv.includes('--desktop-only');
const port = Number(process.env.PORT || 8766);
const CASES = only || ['columns', 'bars', 'stacked', 'timeline', 'heatmap', 'scatter', 'spineplot', 'map'];
const VIEWPORTS = desktopOnly ? [['1280', 1280]] : [['1280', 1280], ['390', 390]];
const THEMES = lightOnly ? ['light'] : ['light', 'dark'];
const BLANK_TILE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64'
);

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const summary = [];
  for (const name of CASES) {
    for (const which of ['before', 'after']) {
      for (const theme of THEMES) {
        for (const [vp, w] of VIEWPORTS) {
          const page = await browser.newPage({ viewport: { width: w, height: 900 }, timezoneId: 'UTC' });
          const errs = [];
          page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
          page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
          await page.route(/tile\.openstreetmap|tile\.osm|basemaps|tiles?\./, (r) =>
            r.fulfill({ body: BLANK_TILE, contentType: 'image/png' })
          );
          const q = 'chart=' + name + (which === 'before' ? '&before' : '') + (theme === 'dark' ? '&dark' : '');
          const url = `http://127.0.0.1:${port}/test/visual/gallery.html?${q}`;
          // dbox 0.1.9 can loop forever cutting a legend label into a margin
          // narrower than "..." (a phone): record it and move on.
          const loaded = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 10000 }).then(() => true, () => false);
          if (!loaded) {
            summary.push({ name, which, theme, vp, file: null, errors: ['freezes the page'] });
            console.log(`${name}-${which}-${theme}-${vp}: FREEZES the page`);
            await Promise.race([page.close({ runBeforeUnload: false }), new Promise((r) => setTimeout(r, 2000))]);
            continue;
          }
          await page.waitForFunction(() => window.__drawn === true, null, { timeout: 15000 }).catch(() => errs.push('never drawn'));
          await page.waitForTimeout(400);
          const pageErrors = await page.evaluate(() => window.__errors || []);
          const file = `${name}-${which}-${theme}-${vp}.png`;
          const box = await page.$('#chart');
          if (box) await box.screenshot({ path: path.join(out, file) });
          const all = errs.concat(pageErrors);
          summary.push({ name, which, theme, vp, file, errors: all });
          console.log(file, all.length ? 'ERRORS: ' + all.join(' | ') : 'ok');
          await page.close();
        }
      }
    }
  }
  fs.writeFileSync(path.join(out, 'summary.json'), JSON.stringify(summary, null, 1));
  await browser.close();
})();
