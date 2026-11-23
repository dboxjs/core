// How a host loads dbox and starts a chart: plain script tags, the chain the
// README teaches, and the entry files package.json points bundlers at.
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');

const root = path.resolve(__dirname, '../..');

// Everything thrown on the page: while it loaded (recorded by the page
// itself) and since.
async function errorsOn(page) {
  return page.evaluate(() => window.__errors);
}

test('dbox loads from plain script tags', async ({ page }) => {
  await page.goto('/test/visual/plain.html');
  expect(await errorsOn(page)).toEqual([]);
  const api = await page.evaluate(() => ({
    chart: typeof (window.dbox && window.dbox.chart),
    bars: typeof (window.dbox && window.dbox.bars),
    leaflet: typeof (window.dbox && window.dbox.leaflet)
  }));
  expect(api).toEqual({ chart: 'function', bars: 'function', leaflet: 'function' });
});

test('a layer chain ends with .end() and goes back to the chart', async ({ page }) => {
  await page.goto('/test/visual/plain.html');
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        dbox
          .chart({
            size: { width: 600, height: 300, margin: { top: 10, right: 10, bottom: 30, left: 40 } },
            xAxis: { enabled: true, scale: 'band' },
            yAxis: { enabled: true, scale: 'linear', minZero: true },
            legendEnabled: false,
            events: { load: resolve }
          })
          .bindTo('#chart')
          .data({ raw: [{ k: 'a', v: 1 }, { k: 'b', v: 3 }, { k: 'c', v: 2 }] })
          .layer(dbox.bars)
          .x('k')
          .y('v')
          .fill('k')
          .colors(['#2a78d6', '#2a78d6', '#2a78d6'])
          .end()
          .draw();
      })
  );
  expect(await errorsOn(page)).toEqual([]);
  await expect(page.locator('#chart svg rect.bar')).toHaveCount(3);
});

test('every entry file package.json names exists', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const named = ['main', 'module', 'jsnext:main', 'browser', 'unpkg', 'jsdelivr', 'types', 'typings']
    .filter((field) => typeof pkg[field] === 'string')
    .map((field) => `${field}: ${pkg[field]}`);
  const missing = named.filter((entry) => !fs.existsSync(path.join(root, entry.split(': ')[1])));
  expect(missing).toEqual([]);
});

test('the package ships its declarations', () => {
  const out = require('child_process').execSync('npm pack --dry-run --json --ignore-scripts', { cwd: root, encoding: 'utf8' });
  const files = JSON.parse(out)[0].files.map((f) => f.path);
  expect(files).toContain('index.d.ts');
  expect(require('../../package.json').types).toBe('index.d.ts');
});
