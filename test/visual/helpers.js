// Shared steps for the browser tests.
const BLANK_TILE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64'
);

const CASES = ['columns', 'bars', 'stacked', 'timeline', 'heatmap', 'scatter', 'spineplot', 'map'];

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

module.exports = { CASES, openCase };
