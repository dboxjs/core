# dbox (`@dboxjs/core`)

dbox is a chart library on d3 v4, shipped as one UMD bundle (`dist/dbox.js`) that bundles the chart packages (bars, timeline, heatmap, scatter, spineplot, leaflet). `index.d.ts` declares the public API.

## Build

1. Link `node_modules/@dboxjs/{bars,heatmap,leaflet,scatter,spineplot,timeline}` to sibling checkouts of those chart repos. Nothing in the build checks that they are links: if `npm install` has put a published package there instead, the build bundles that copy. Check with `ls -l node_modules/@dboxjs`.
2. `npx rollup -c rollup.config.js`
3. `npx prettier@2.8.8 --single-quote --write dist/dbox.js`
4. `npx uglifyjs ./dist/dbox.js -c -m -o ./dist/dbox.min.js`

## Test

- `npm test` runs the type check (`npm run typecheck`), then Playwright.
- Set `DBOX_TEST_PORT` to run the tests on a free port: `DBOX_TEST_PORT=8768 npm test`.
- Gallery cases are in `test/visual/cases.js`; API cases are in `test/visual/api-cases.js`, and `test/visual/api.spec.js` checks them.

## Rules for code that uses dbox

Check each rule against the evidence in its comment before you rely on it.

<!-- rules:start -->
- Load d3 4, lodash, topojson, d3-tip and Leaflet, in that order, before dbox.
  <!-- evidence: packaging.spec.js, with plain.html -->
- Use only d3 v4 APIs.
  <!-- evidence: dependencies.d3 is ^4.13.0 -->
- End a layer's settings with `.end()` to get back to the chart, then `.draw()`. This works from 0.2.1 on.
  <!-- evidence: packaging.spec.js -->
- Make colours follow the entity, not its rank. With a legend of two or more names, an array of colours goes to the legend's names in order, so list the names and the colours in the same order. With no legend, an array goes out in the order each category is first drawn: bars then need a `d3.scaleOrdinal()` with its domain set (one colour for every bar can stay an array), and timeline, scatter and spineplot take only an array, so keep the order of the data stable. Heatmap and leaflet take their colours from the lowest value to the highest. Keep a filtered-out series in the legend and its colour in the array.
  <!-- evidence: test/visual/api.spec.js "an array of colours goes to the legend names in order, whatever order the data draws in" (scatter, timeline, stacked bars) and "with no legend an array of colours goes out in the order each category is first drawn"; "bars colour their marks with a d3 scale"; the one-colour array is the gallery's columns case (test/visual/cases.js, colors(F.r01.map(() => BLUE))); the legend sets the shared colour domain in lib/chart.js drawLegend (when it has two or more entries); spineplot and grouped bars behave as scatter and bars do (measured by hand); heatmap builds a linear or quantile scale over its colours and leaflet a d3.scaleQuantize, so both run lowest value to highest (heatmap.js colorScale, leaflet.js scales); the scale verdicts are in test/types/api-verdicts.json -->
- Theme with the CSS variables `--dbox-text`, `--dbox-text-secondary`, `--dbox-text-muted`, `--dbox-axis`, `--dbox-grid`, `--dbox-surface`, `--dbox-tooltip-bg`, `--dbox-tooltip-text` and `--dbox-tooltip-border`. Set the first six on the chart's container or an ancestor. Set the three tooltip variables on `:root` (or `body`): tooltips are appended to `document.body`, so a variable on the container never reaches them.
  <!-- evidence: test/visual/api.spec.js "the --dbox-axis, --dbox-text-muted and --dbox-text variables restyle a chart" sets three of them and checks the axis stroke, the tick label fill and the legend title fill; the rest are read in lib/chart.js:24-31 and :69; the tooltip style is lib/chart.js:190-198, and d3-tip appends the tooltip to document.body (d3-tip/dist/index.js:20,30), hence :root for the three tooltip variables -->
- Don't copy 0.1.9 workarounds, such as a `window.require` stand-in.
  <!-- evidence: packaging.spec.js -->
- Don't use radar, distro or treemap: they are not maintained.
  <!-- evidence: test/visual/helpers.js notes -->
- Use only methods and options in `index.d.ts`.
  <!-- evidence: npm run typecheck -->
<!-- rules:end -->

## Documentation

The docs are at https://dboxjs.github.io/docs/. For an index an agent can read, fetch https://dboxjs.github.io/docs/llms.txt.
