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
  await page.goto('/test/visual/api.html');
  await page.evaluate(() => window.API_CASES.destroyThenRedraw());
  await page.waitForSelector('#chart svg rect');
  await page.waitForTimeout(300);
  const n = await page.locator('#chart svg').count();
  const mid = await page.evaluate(() => window.__afterDestroy);
  verdicts.destroyThenRedraw = {
    verdict: n === 1 && mid === 0 ? 'kept' : 'dropped',
    member: 'Chart.destroy(): void',
    evidence: 'right after destroy() #chart holds ' + mid + ' svg; after the redraw it holds ' + n
  };
  expect(mid).toBe(0);
  expect(n).toBe(1);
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

test('the --dbox-axis, --dbox-text-muted and --dbox-text variables restyle a chart', async ({ page }) => {
  await draw(page, 'themeVariables');
  const got = await page.evaluate(() => ({
    axis: getComputedStyle(document.querySelector('#chart .domain')).stroke,
    tick: getComputedStyle(document.querySelector('#chart .tick text')).fill,
    legendTitle: getComputedStyle(document.querySelector('#chart .legend-title')).fill
  }));
  expect(got.axis).toBe('rgb(1, 2, 3)');
  expect(got.tick).toBe('rgb(7, 8, 9)');
  expect(got.legendTitle).toBe('rgb(4, 5, 6)');
  verdicts.themeVariables = {
    verdict: 'kept',
    member: 'the --dbox-* theme variables (rule in AGENTS.md)',
    evidence: 'with --dbox-axis rgb(1, 2, 3), --dbox-text rgb(4, 5, 6) and --dbox-text-muted rgb(7, 8, 9) set on #chart, an axis line strokes ' + got.axis + ', a tick label fills ' + got.tick + ' and the legend title fills ' + got.legendTitle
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
    evidence: 'first rect.bar fill is ' + got + ', the colour the scale gives south; holds only for a scale with its domain set: an empty domain is replaced by the default colours (bars.js:414-430)'
  };
});

// Colours and the legend. Each case draws Beta first and lists Alpha first in
// the legend; the colours are red then blue.
const RED = 'rgb(255, 0, 0)';
const BLUE = 'rgb(0, 0, 255)';

// What each name drew in, read off the marks: [name, computed colour] pairs.
async function colourOf(page, kind) {
  return page.evaluate((k) => {
    const out = {};
    const name = (el) => {
      const d = el.__data__;
      let key = d && (d.name || (d.datum && d.datum.g) || d.key || (d.data && d.data.key));
      if (!key && el.parentNode && el.parentNode.__data__) key = el.parentNode.__data__.key;
      return key;
    };
    const sel = k === 'timeline' ? 'svg path.line' : k === 'scatter' ? 'svg circle' : 'svg rect.bar, svg rect';
    document.querySelectorAll(sel).forEach((el) => {
      const key = name(el);
      if (key === 'Alpha' || key === 'Beta') out[key] = getComputedStyle(el)[k === 'timeline' ? 'stroke' : 'fill'];
    });
    return out;
  }, kind);
}

test('an array of colours goes to the legend names in order, whatever order the data draws in', async ({ page }) => {
  const seen = {};
  for (const [id, kind] of [['scatterColourOrder', 'scatter'], ['timelineColourOrder', 'timeline'], ['stackedColourOrder', 'stacked']]) {
    await draw(page, id);
    seen[id] = await colourOf(page, kind);
    // Alpha is first in the legend, so it gets the first colour, though Beta draws first.
    expect(seen[id], id).toEqual({ Alpha: RED, Beta: BLUE });
  }
  verdicts.colourOrderWithLegend = {
    verdict: 'kept',
    member: 'Scatter.colors, Timeline.colors, Bars.colors: an array goes to the legend names in order',
    evidence: 'data drawn Beta then Alpha, legend [Alpha, Beta], colours [red, blue]: ' + JSON.stringify(seen)
  };
});

test('with no legend an array of colours goes out in the order each category is first drawn', async ({ page }) => {
  await draw(page, 'scatterNoLegendOrder');
  // Beta is first in the rows, so Beta gets the first colour.
  expect(await colourOf(page, 'scatter')).toEqual({ Beta: RED, Alpha: BLUE });
  verdicts.colourOrderNoLegend = {
    verdict: 'kept',
    member: 'Scatter.colors: with no legend an array goes out in first-drawn order',
    evidence: 'rows draw Beta first; colours [red, blue]; Beta is red, Alpha is blue'
  };
});

// Cases that ran and failed, so their code is gone. Kept here as the record:
// the run showed what is written, and the declarations were left out or narrowed.
const DROPPED = {
  customTip: {
    verdict: 'dropped',
    member: 'Bars.tip(html: (row: Row) => string)',
    evidence: 'ignored on plain bars: hovering the first rect.bar showed the default tooltip, with no <b> from the custom function; used only by grouped and stacked bars, called with {key, axis, value}'
  },
  axisFormats: {
    verdict: 'dropped',
    member: 'AxisConfig.decimals, formatPreffix, formatSuffix',
    evidence: 'the y tick formatter runs only when yAxis.ticks is set (lib/chart.js:713-719); without it the tick labels read 0.0, 0.5, 1.0 although the bar value labels take the format ($3 M); with ticks: {} they read $0 M to $5 M, and decimals does not pad integer ticks. Left undeclared (R9): ticks has no tested shape'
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
