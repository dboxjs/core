// Shared steps for the browser tests.
const BLANK_TILE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64'
);

// The chart types Vpress can draw (contract checks and screenshots)...
const CASES = ['columns', 'bars', 'stacked', 'grouped', 'timeline', 'heatmap', 'scatter', 'spineplot', 'map'];
// dbox's other types, radar and distro, are not here: with their documented
// calls neither draws in dbox 0.1.9 or in this build (distro throws in
// d3.axis, radar draws nothing). Vpress uses neither. cases.js keeps a first
// attempt at each for whoever takes them on.
// Treemap is shown before/after only: it draws no labels at all (so the text
// checks would pass on nothing) and is not restyled yet; Vpress's list of
// accepted chart types leaves it out.
const EXTRA = ['treemap'];

/**
 * Open the gallery on one case and wait until it has drawn.
 * Map tiles are answered with a blank image: no network in tests.
 * @returns {Promise<string[]>} errors from the page
 */
async function openCase(page, name, { dark = false, before = false, checkbox = false, emptySeries = false, labels = false } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.route(/tile\.openstreetmap|tile\.osm|basemaps|tiles?\./, (r) =>
    r.fulfill({ body: BLANK_TILE, contentType: 'image/png' })
  );
  const q = 'chart=' + name + (dark ? '&dark' : '') + (before ? '&before' : '') + (checkbox ? '&checkbox' : '') + (emptySeries ? '&emptySeries' : '') + (labels ? '&labels' : '');
  await page.goto('/test/visual/gallery.html?' + q);
  await page.waitForFunction(() => window.__drawn === true, null, { timeout: 15000 });
  // Let transitions settle.
  await page.waitForTimeout(700);
  const pageErrors = await page.evaluate(() => window.__errors || []);
  return errors.concat(pageErrors);
}

module.exports = { CASES, EXTRA, openCase };
