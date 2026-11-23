// The API cases in api-cases.js are what the guides show. Each one runs on a
// plain page and is checked for what the guide says it does. The ones that
// pass are declared in index.d.ts; the verdicts, kept or dropped, are written
// to test/types/api-verdicts.json for the docs to read.
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');

const root = path.resolve(__dirname, '../..');
const verdicts = {};

async function draw(page, name) {
  await page.goto('/test/visual/api.html');
  expect(await page.evaluate(() => window.__errors)).toEqual([]);
  await page.evaluate((n) => window.API_CASES[n](), name);
  // Drawing is asynchronous: wait for something drawn, then let it settle.
  await page.waitForSelector('#chart svg rect, #chart svg path.line, #chart svg circle');
  await page.waitForTimeout(300);
}

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return 'rgb(' + [n >> 16, (n >> 8) & 255, n & 255].join(', ') + ')';
}

test.describe.configure({ mode: 'serial' });

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'checked once, at desktop size');
});

test('drawing twice without destroy: how many svg are left', async ({ page }) => {
  await draw(page, 'drawTwice');
  const svgCount = await page.locator('#chart svg').count();
  verdicts.drawTwice = { svgCount, destroyRuleKept: svgCount > 1 };
  expect(svgCount).toBeGreaterThan(0);
});

test('destroy then draw again leaves one svg', async ({ page }) => {
  await draw(page, 'destroyThenRedraw');
  const n = await page.locator('#chart svg').count();
  verdicts.destroyThenRedraw = {
    verdict: n === 1 ? 'kept' : 'dropped',
    member: 'Chart.destroy(): void',
    evidence: 'draw, destroy, draw leaves ' + n + ' svg in #chart'
  };
  expect(n).toBe(1);
});

test('a custom tip shows on hover', async ({ page }) => {
  await draw(page, 'customTip');
  await page.locator('#chart rect.bar').first().hover();
  const tip = page.locator('.d3-tip').filter({ hasText: '2020' });
  await expect(tip.first()).toBeVisible();
  verdicts.customTip = {
    verdict: 'kept',
    member: 'Bars.tip(html: (row: Row) => string): this',
    evidence: 'hovering the first rect.bar shows a .d3-tip containing 2020'
  };
});

test('data can be a CSV file', async ({ page }) => {
  await draw(page, 'csvBars');
  await expect(page.locator('#chart rect.bar')).toHaveCount(38);
  const tallest = await page.evaluate(() => {
    let best = null;
    d3.selectAll('#chart rect.bar').each(function (d) {
      const h = +this.getAttribute('height');
      if (!best || h > best.h) best = { h, year: d.year };
    });
    return best.year;
  });
  // dbox hands the year back as a number.
  expect(String(tallest)).toBe('1995');
  verdicts.csvBars = {
    verdict: 'kept',
    member: 'CsvData { csv: string }, ChartData = RawData | CsvData',
    evidence: '38 rect.bar from fixtures/prodes.csv; the tallest is 1995'
  };
});

test('bars colour their marks with a d3 scale', async ({ page }) => {
  await draw(page, 'barsColorScale');
  // The case draws south first, and the scale gives south the second colour.
  const got = await page.locator('#chart rect.bar').first().evaluate((el) => getComputedStyle(el).fill);
  expect(got).toBe(rgb('#eb6834'));
  verdicts.barsColorScale = {
    verdict: 'kept',
    member: 'Bars.colors(colors: Colors) takes a scale',
    evidence: 'first rect.bar fill is ' + got + ', the colour the scale gives south'
  };
});

// Cases that ran and failed, so their code is gone. Kept here as the record:
// the run showed what is written, and the declarations were left out or narrowed.
const DROPPED = {
  axisFormats: {
    verdict: 'dropped',
    member: 'AxisConfig.decimals, formatPreffix, formatSuffix',
    evidence: 'with yAxis decimals 1, prefix $ and suffix M, the y tick labels read 0.0, 0.5, 1.0, unformatted; the bar value labels did take them ($3 M)'
  },
  scatterColorScale: {
    verdict: 'dropped',
    member: 'Scatter.colors(colors: Colors) takes a scale; narrowed to string[]',
    evidence: 'first circle.scatter-0 fill is rgb(49, 130, 189), the default; the scale gives rgb(235, 104, 52)'
  },
  spineplotColorScale: {
    verdict: 'dropped',
    member: 'Spineplot.colors(colors: Colors) takes a scale; narrowed to string[]',
    evidence: 'first g.division rect fill is rgb(31, 119, 180), the default; the scale gives rgb(235, 104, 52)'
  },
  timelineColorScale: {
    verdict: 'dropped',
    member: 'Timeline.colors(colors: Colors) takes a scale; narrowed to string[]',
    evidence: 'first path.line stroke is rgb(31, 119, 180), the default; the scale gives rgb(235, 104, 52); timeline.js rebuilds the scale from config.colors'
  }
};

test('write the verdicts', () => {
  Object.assign(verdicts, DROPPED);
  // Sorted keys, so a re-run with the same result writes the same bytes.
  const sorted = {};
  Object.keys(verdicts).sort().forEach((k) => (sorted[k] = verdicts[k]));
  fs.writeFileSync(
    path.join(root, 'test/types/api-verdicts.json'),
    JSON.stringify(sorted, null, 2) + '\n'
  );
});
