# dbox (`@dboxjs/core`)

dbox is a chart library on d3 v4, shipped as one UMD bundle (`dist/dbox.js`) that bundles the chart packages (bars, timeline, heatmap, scatter, spineplot, leaflet). `index.d.ts` declares the public API.

## Build

Run `~/code/dboxjs/build.sh`. It runs rollup, prettier and uglify, and it stops if the chart symlinks in `node_modules/@dboxjs/` are lost.

## Test

- `npm test` runs the type check (`npm run typecheck`), then Playwright.
- Set `DBOX_TEST_PORT` to run the tests on a free port: `DBOX_TEST_PORT=8768 npm test`.
- Gallery cases are in `test/visual/cases.js`; API cases are in `test/visual/api.spec.js`.

## Rules for code that uses dbox

Check each rule against the evidence in its comment before you rely on it.

<!-- rules:start -->
- Load d3 4, lodash, topojson, d3-tip and Leaflet, in that order, before dbox.
  <!-- evidence: packaging.spec.js, with plain.html -->
- Use only d3 v4 APIs.
  <!-- evidence: dependencies.d3 is ^4.13.0 -->
- End a layer's settings with `.end()` to get back to the chart, then `.draw()`. This works from 0.2.1 on.
  <!-- evidence: packaging.spec.js -->
- Make colours follow the entity, not its rank: pass a `d3.scaleOrdinal()` with an explicit domain.
  <!-- evidence: the bars gallery case -->
- Pass colours as an array of hex strings. Only bars also take a d3 ordinal scale, and only with its domain set.
  <!-- evidence: test/visual/api.spec.js colour-scale verdicts: bars follow the scale; timeline, scatter and spineplot rebuild their colours and ignore it -->
- Theme with the `--dbox-*` variables, not inline overrides.
  <!-- evidence: contract.spec.js -->
- Don't copy 0.1.9 workarounds, such as a `window.require` stand-in.
  <!-- evidence: packaging.spec.js -->
- Don't use radar, distro or treemap: they are not maintained.
  <!-- evidence: test/visual/helpers.js notes -->
- Use only methods and options in `index.d.ts`.
  <!-- evidence: npm run typecheck -->
<!-- rules:end -->

## Documentation

The docs are at https://dboxjs.github.io/docs/. For an index an agent can read, fetch https://dboxjs.github.io/docs/llms.txt.
