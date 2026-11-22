// The look dbox promises a host (dboxjs/core#75), checked on every chart type
// in light and dark, at 1280 px and 390 px. Each check reads the drawn SVG, so
// it holds whatever the data or the chart type.
const { test, expect } = require('@playwright/test');
const { CASES, openCase } = require('./helpers');

/** Everything the checks need, read from the page in one pass. */
function readChart() {
  const root = document.getElementById('chart');
  const bodyStyle = getComputedStyle(document.body);

  function visible(el) {
    if (!el.getClientRects().length) return false;
    for (let n = el; n && n !== root; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
      if (n.getAttribute && n.getAttribute('opacity') === '0') return false;
    }
    return true;
  }
  function rgb(str) {
    // Chrome reports color-mix() results as color(srgb r g b / a), 0–1.
    const srgb = str.match(/color\(srgb ([^)]+)\)/);
    if (srgb) {
      const p = srgb[1].split(/[ /]+/).filter(Boolean).map(Number);
      return { r: p[0] * 255, g: p[1] * 255, b: p[2] * 255, a: p.length > 3 ? p[3] : 1 };
    }
    const m = str.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  function lum(c) {
    const f = (v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }
  const bg = rgb(bodyStyle.backgroundColor);
  function contrast(fill) {
    const c = rgb(fill);
    if (!c || !bg) return null;
    // Blend a translucent fill over the page.
    const mix = {
      r: c.r * c.a + bg.r * (1 - c.a),
      g: c.g * c.a + bg.g * (1 - c.a),
      b: c.b * c.a + bg.b * (1 - c.a)
    };
    const a = lum(mix);
    const b = lum(bg);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }

  // Text outside the plotted marks: axes, legends, titles, labels. Text inside
  // a filled mark (a heatmap cell, a bar segment) is judged against the mark,
  // not the page, and is left to the screenshots.
  const texts = [...root.querySelectorAll('svg text, .leaflet-marker-icon, .leaflet-tooltip')]
    .filter((t) => t.textContent.trim() !== '' && visible(t))
    .map((t) => {
      const s = getComputedStyle(t);
      const r = t.getBoundingClientRect();
      const own = (t.getAttribute('class') || '').split(/\s+/);
      const cls = own.join(' ') + ' ' + (t.parentElement.getAttribute('class') || '');
      return {
        text: t.textContent.trim(),
        cls,
        family: s.fontFamily,
        weight: Number(s.fontWeight),
        fill: s.fill && s.fill !== 'none' ? s.fill : s.color,
        transform: t.getAttribute('transform') || '',
        box: { x: r.x, y: r.y, w: r.width, h: r.height },
        // Drawn on a filled mark (a stacked segment, a map region): its
        // contrast is against the mark, so the page-contrast rule skips it.
        // (.dbox-on-mark: dbox picks that text's ink for its mark, see inkOn.)
        onMark: !!t.closest('.division, .leaflet-zoom-animated, .dbox-on-mark'),
        // Only an axis or legend title may be bold (its own class, not a parent's).
        title: own.includes('legend-title') || own.includes('axis-title'),
        markInk: (() => {
          // For text on a mark: its contrast with the mark under it, and the
          // best either ink (white or near-black) could have had.
          if (!t.closest('.division, .leaflet-zoom-animated, .dbox-on-mark')) return null;
          const cx = r.x + r.width / 2;
          const cy = r.y + r.height / 2;
          const under = document.elementsFromPoint(cx, cy).find((el) => el !== t && !el.closest('text') && /^(rect|path|circle)$/i.test(el.tagName));
          if (!under) return null;
          const markFill = rgb(getComputedStyle(under).fill);
          const ink = rgb(s.fill && s.fill !== 'none' ? s.fill : s.color);
          if (!markFill || !ink) return null;
          const ratio = (a, b) => {
            const x = lum(a);
            const y = lum(b);
            return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
          };
          const white = { r: 255, g: 255, b: 255 };
          const dark = { r: 26, g: 26, b: 25 };
          return { got: ratio(ink, markFill), best: Math.max(ratio(white, markFill), ratio(dark, markFill)) };
        })()
      };
    });

  const domains = [...root.querySelectorAll('svg .domain')].filter(visible).map((d) => parseFloat(getComputedStyle(d).strokeWidth));
  return {
    bodyFamily: bodyStyle.fontFamily,
    texts: texts.map((t) => Object.assign(t, { contrast: contrast(t.fill) })),
    domains,
    checkboxes: root.querySelectorAll('.legend-checkbox').length,
    chartBox: (() => {
      const r = root.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    })(),
    pageWidth: document.documentElement.scrollWidth,
    viewport: window.innerWidth,
    heatCells: [...root.querySelectorAll('.grid-cell')].slice(0, 50).map((c) => ({
      rx: Number(c.getAttribute('rx') || 0),
      stroke: getComputedStyle(c).stroke === 'none' ? 0 : parseFloat(getComputedStyle(c).strokeWidth) || 0
    })),
    timelineDots: [...root.querySelectorAll('.dot')].filter(visible).length,
    // Rings, halos, hairlines and panels dbox draws "in the page's surface
    // colour": they must match the page, light or dark, tokens or not.
    surfaceMismatch: [...root.querySelectorAll('[style*="var(--dbox-surface"]')]
      .map((el) => {
        const st = el.getAttribute('style');
        const prop = /stroke:\s*var\(--dbox-surface/.test(st) ? 'stroke' : 'fill';
        const c = rgb(getComputedStyle(el)[prop]);
        if (!c || !bg) return null;
        const off = Math.abs(c.r - bg.r) + Math.abs(c.g - bg.g) + Math.abs(c.b - bg.b);
        return off > 6 ? el.tagName + '.' + (el.getAttribute('class') || '') + ' ' + prop + ' ' + getComputedStyle(el)[prop] : null;
      })
      .filter(Boolean)
      .slice(0, 3),
    inlineOpacityDots: [...root.querySelectorAll('circle')].filter((c) => c.style.opacity !== '').length
  };
}

function overlaps(texts) {
  const found = [];
  // Every label counts here, on a mark or not: none may sit on another.
  const free = texts;
  for (let i = 0; i < free.length; i++) {
    for (let j = i + 1; j < free.length; j++) {
      const a = free[i].box;
      const b = free[j].box;
      const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      // Glyph boxes include line spacing; a few px² of touch is not a collision.
      if (w > 1 && h > 3 && w * h > 12) found.push(free[i].text + ' × ' + free[j].text);
    }
  }
  return found;
}

// Every case as dbox draws it by default, plus heatmap with value labels on.
const RUNS = CASES.map((name) => ({ name, labels: false })).concat([
  { name: 'heatmap', labels: true },
  { name: 'timeline', labels: true }
]);

for (const { name, labels } of RUNS) {
  for (const dark of [false, true]) {
    test(`${name}${labels ? ' with labels' : ''} ${dark ? 'dark' : 'light'}: draws with the host's look`, async ({ page }) => {
      const errors = await openCase(page, name, { dark, labels });
      expect(errors, 'page errors').toEqual([]);
      const c = await page.evaluate(readChart);

      // 1. Type: the page's font, regular weight except titles.
      const svgTexts = c.texts.filter((t) => !/leaflet/.test(t.cls));
      const foreign = [...new Set(svgTexts.filter((t) => t.family !== c.bodyFamily).map((t) => t.family + ' on "' + t.text + '"'))].slice(0, 3);
      expect.soft(foreign, "text not in the page's font").toEqual([]);
      const heavy = c.texts.filter((t) => !t.title && t.weight >= 600).map((t) => t.text);
      expect.soft(heavy, 'bold text that is not a title').toEqual([]);

      // 2. Axes: 1 px at most.
      for (const w of c.domains) expect.soft(w, 'axis line width').toBeLessThanOrEqual(1);

      // 3. Labels are fitted, never cut mid-word or turned sideways.
      const cut = c.texts.filter((t) => /\.\.\.$/.test(t.text)).map((t) => t.text);
      expect.soft(cut, 'labels cut with "..."').toEqual([]);
      // A vertical axis title may run up the axis; data labels may not.
      const turned = c.texts.filter((t) => !t.title && /rotate\((?!0)/.test(t.transform)).map((t) => t.text);
      expect.soft(turned, 'labels turned sideways').toEqual([]);

      // 4. No text drawn over other text, and none cut off at the chart's edge.
      const outside = c.texts
        .filter(
          (t) =>
            t.box.y < c.chartBox.top - 1 ||
            t.box.x < c.chartBox.left - 1 ||
            t.box.x + t.box.w > c.chartBox.right + 1 ||
            t.box.y + t.box.h > c.chartBox.bottom + 1
        )
        .map((t) => t.text);
      expect.soft(outside, 'text outside the chart').toEqual([]);
      expect.soft(overlaps(c.texts), 'overlapping text').toEqual([]);

      // 5. Readable: text off the marks meets 4.5:1 against the page.
      const faint = c.texts
        .filter((t) => !t.onMark && t.contrast !== null && t.contrast < 4.5)
        .map((t) => `${t.text} (${t.contrast.toFixed(2)}:1)`);
      expect.soft(faint, 'text below 4.5:1').toEqual([]);

      // Text on a mark uses the better of the two inks for that mark.
      const poorInk = c.texts
        .filter((t) => t.markInk && t.markInk.got < t.markInk.best - 0.05)
        .map((t) => `${t.text} (${t.markInk.got.toFixed(2)}:1, could be ${t.markInk.best.toFixed(2)}:1)`);
      expect.soft(poorInk, 'text on a mark in the weaker ink').toEqual([]);

      // 6. Legends: a plain key unless a host asks for checkboxes; no copy in the code.
      expect.soft(c.checkboxes, 'checkbox legend by default').toBe(0);
      expect.soft(c.texts.filter((t) => /Desplázate|cursor/.test(t.text)).length, 'hard-coded copy').toBe(0);

      // 7. Fits the screen.
      expect.soft(c.pageWidth, 'chart wider than the screen').toBeLessThanOrEqual(c.viewport);

      // 8. Per type.
      for (const cell of c.heatCells) {
        expect.soft(cell.rx, 'heatmap cell corners').toBe(0);
        expect.soft(cell.stroke, 'heatmap cell stroke').toBe(0);
      }
      if (name === 'timeline') expect.soft(c.timelineDots, 'markers on every point').toBe(0);
      expect.soft(c.inlineOpacityDots, 'inline opacity a host cannot override').toBe(0);
      expect.soft(c.surfaceMismatch, "surface-coloured marks that don't match the page").toEqual([]);
    });
  }
}

// Tooltips: with no host CSS, a card in the page's font that reads in
// light and dark (dbox's default, overridable by any .d3-tip rule).
for (const dark of [false, true]) {
  test(`tooltip ${dark ? 'dark' : 'light'}: a readable card by default`, async ({ page }) => {
    await openCase(page, 'bars', { dark });
    await page.hover('#chart rect.bar >> nth=10');
    const tip = await page.waitForSelector('.d3-tip', { state: 'visible', timeout: 3000 });
    const s = await tip.evaluate((el) => {
      const cs = getComputedStyle(el);
      const parse = (str) => {
        const m = str.match(/rgba?\(([^)]+)\)/);
        return m ? m[1].split(/[ ,/]+/).filter(Boolean).map(Number) : null;
      };
      const lum = (p) => {
        const f = (v) => {
          v /= 255;
          return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
        };
        return 0.2126 * f(p[0]) + 0.7152 * f(p[1]) + 0.0722 * f(p[2]);
      };
      const a = parse(cs.backgroundColor);
      const b = parse(cs.color);
      const ratio = a && b ? (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05) : 0;
      return { bg: cs.backgroundColor, alpha: a && a.length > 3 ? a[3] : 1, ratio, family: cs.fontFamily, body: getComputedStyle(document.body).fontFamily };
    });
    expect(s.alpha, 'tooltip background is opaque').toBeGreaterThan(0.9);
    expect(s.ratio, 'tooltip text contrast').toBeGreaterThanOrEqual(4.5);
    expect(s.family, "tooltip in the page's font").toBe(s.body);
  });
}

// A page that switches to dark and redraws into the same container: the
// surface colour dbox read on the first draw must not stick.
test('a redraw after the page turns dark follows the page', async ({ page }) => {
  await openCase(page, 'stacked');
  await page.evaluate(() => {
    document.body.classList.add('dark');
    window.__redraw();
  });
  await page.waitForFunction(() => window.__drawn === true);
  await page.waitForTimeout(700);
  const off = await page.evaluate(() => {
    const bg = getComputedStyle(document.body).backgroundColor;
    return [...document.querySelectorAll('#chart [style*="var(--dbox-surface"]')]
      .map((el) => getComputedStyle(el).stroke)
      .filter((c) => c !== 'none' && c !== bg)
      .slice(0, 2)
      .concat(bg);
  });
  expect(off.slice(0, -1), 'surface marks after the switch (page is ' + off[off.length - 1] + ')').toEqual([]);
});

// A series with no values (a host filtered it out) must not stop the chart.
test('timeline: a series with no values draws the others', async ({ page }) => {
  const errors = await openCase(page, 'timeline', { emptySeries: true });
  expect(errors, 'page errors').toEqual([]);
  const ends = await page.$$eval('#chart .dbox-end-label', (ts) => ts.map((t) => t.textContent));
  expect(ends).toEqual(['Senate 65.3', 'House 57.8']);
});

// A host that asks for a checkbox legend (the Vpress editor) gets one row per
// series, whatever height its container has when the chart draws.
test('checkbox legend: a row per series when a host asks for it', async ({ page }) => {
  const errors = await openCase(page, 'stacked', { checkbox: true });
  expect(errors, 'page errors').toEqual([]);
  const rows = await page.$$eval('#chart .legend-checkbox', (rs) => rs.map((r) => r.textContent.trim()));
  expect(rows).toEqual(['White', 'Pardo', 'Black', 'Asian', 'Indigenous']);
});

// Year ticks in a time zone whose 1920 offset has seconds (Chile, −4:42:45).
// d3 4.13's own d3-time 1.0.8 rounds minutes in UTC and labels the tick ":00".
// Fixed by d3-time 1.1 and by the d3 7 upgrade (dboxjs/core#74); expected to
// fail until then, and to tell us when it starts passing.
test.describe('time zones', () => {
  test.use({ timezoneId: 'America/Santiago' });
  test.fail('timeline year ticks read as years in America/Santiago', async ({ page }) => {
    await openCase(page, 'timeline');
    const labels = await page.$$eval('.x.axis .tick text', (ts) => ts.map((t) => t.textContent));
    expect(labels.filter((l) => !/^\d{4}$/.test(l))).toEqual([]);
  });
});
