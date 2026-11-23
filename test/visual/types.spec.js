// The declarations in index.d.ts promise methods. This checks each one exists
// on the real library, so a declared method can't be a typo or a leftover.
// It also records the runtime methods the declarations leave out, in
// test/types/undeclared.json, for the docs to read.
const fs = require('fs');
const path = require('path');
const ts = require('typescript');
const { test, expect } = require('@playwright/test');

const root = path.resolve(__dirname, '../..');
const LAYERS = ['Bars', 'Timeline', 'Heatmap', 'Scatter', 'Spineplot', 'Leaflet'];
const INTERNAL = [
  'init', 'scales', 'setScales', 'loadData', 'initLayers', 'drawSVG', 'drawLayers',
  'drawLegend', 'drawGrid', 'drawAxes', 'updateAxis', 'mapData', 'getDomains',
  'config', 'size', 'grid', 'axes', 'getLayer', 'dispatch', 'data', 'draw',
  'drawLabels', 'decimals', 'formatPreffix', 'formatSuffix'
];

// What index.d.ts declares: method names per interface, and the exports.
function readDeclarations() {
  const file = path.join(root, 'index.d.ts');
  const src = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.ES2019, true);
  const methods = {};
  const exportsList = [];
  src.forEachChild((node) => {
    if (ts.isInterfaceDeclaration(node)) {
      methods[node.name.text] = node.members
        .filter((m) => ts.isMethodSignature(m) ||
          (ts.isPropertySignature(m) && m.type && ts.isFunctionTypeNode(m.type)))
        .map((m) => m.name.getText(src));
    } else if (ts.isFunctionDeclaration(node) && node.name) {
      exportsList.push(node.name.text);
    } else if (ts.isVariableStatement(node)) {
      node.declarationList.declarations.forEach((d) => exportsList.push(d.name.getText(src)));
    }
  });
  return { methods, exports: exportsList };
}

test('declared methods exist on dbox, the chart and every layer', async ({ page }) => {
  const decl = readDeclarations();
  for (const name of ['Chart', 'Layer'].concat(LAYERS)) {
    expect(decl.methods[name], name + ' is declared').toBeTruthy();
    expect(decl.methods[name].length, name + ' declares methods').toBeGreaterThan(0);
  }
  expect(decl.exports.slice().sort()).toEqual(
    ['bars', 'chart', 'heatmap', 'leaflet', 'scatter', 'spineplot', 'timeline']
  );
  await page.goto('/test/visual/plain.html');

  const found = await page.evaluate(
    ({ layers, internal, declared }) => {
      const own = (o) => Object.keys(o).filter((k) => typeof o[k] === 'function');
      const isInternal = (k) =>
        internal.indexOf(k) >= 0 || k[0] === '_' || /^(draw|build)/.test(k);
      const cfg = {
        size: { width: 300, height: 200, margin: { top: 10, right: 10, bottom: 10, left: 10 } },
        bindTo: 'chart',
        // The leaflet layer needs a map config to be constructed.
        map: {
          topojson: {
            url: 'x.json', center: [23.6, -102.5], objects: ['states'], zoom: 5,
            parser: (d) => d.id, id: (d) => String(d.id)
          }
        }
      };
      const runtime = { dbox: own(dbox), Chart: own(dbox.chart(cfg)) };
      layers.forEach((name) => {
        runtime[name] = own(dbox.chart(cfg).layer(dbox[name.toLowerCase()]));
      });
      const undeclared = {};
      Object.keys(runtime).forEach((name) => {
        if (name === 'dbox') return;
        const have = declared[name].concat(layers.indexOf(name) >= 0 ? declared.Layer : []);
        undeclared[name] = runtime[name]
          .filter((k) => have.indexOf(k) < 0 && !isInternal(k))
          .sort();
      });
      return { runtime, undeclared };
    },
    { layers: LAYERS, internal: INTERNAL, declared: decl.methods }
  );

  const missing = [];
  decl.exports.forEach((n) => {
    if (found.runtime.dbox.indexOf(n) < 0) missing.push('dbox.' + n);
  });
  decl.methods.Chart.forEach((n) => {
    if (found.runtime.Chart.indexOf(n) < 0) missing.push('Chart.' + n);
  });
  LAYERS.forEach((name) => {
    decl.methods[name].concat(decl.methods.Layer).forEach((n) => {
      if (found.runtime[name].indexOf(n) < 0) missing.push(name + '.' + n);
    });
  });
  expect(missing).toEqual([]);

  // Sorted keys and lists, so a re-run with the same surface writes the same bytes.
  const sorted = {};
  Object.keys(found.undeclared).sort().forEach((k) => (sorted[k] = found.undeclared[k]));
  fs.writeFileSync(
    path.join(root, 'test/types/undeclared.json'),
    JSON.stringify(sorted, null, 2) + '\n'
  );
});
