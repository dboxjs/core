// @ts-check
// Each line below is a mistake the types must catch. If a directive is
// reported as unused, the types stopped catching that mistake.
(function () {
  var size = { width: 600, height: 400, margin: { top: 0, right: 0, bottom: 0, left: 0 } };
  var c = dbox.chart({ size: size });
  // @ts-expect-error  a method no layer has
  c.layer(dbox.bars).nope('x');
  // @ts-expect-error  radar is not maintained, so not typed
  c.layer(dbox.radar);
  // @ts-expect-error  columns are named by string
  c.layer(dbox.bars).x(5);
  // @ts-expect-error  an axis scale the types don't declare
  dbox.chart({ size: size, xAxis: { enabled: true, scale: 'log' } });
  // @ts-expect-error  the deprecated top-level format keys
  dbox.chart({ size: size, decimals: 1 });
  // @ts-expect-error  timeline label modes are last and all
  c.layer(dbox.timeline).labels('some');
  // Every layer has end(), so each can stand where a Layer is wanted.
  /** @type {import('../../index').Layer[]} */
  var layers = [
    c.layer(dbox.bars), c.layer(dbox.timeline), c.layer(dbox.heatmap),
    c.layer(dbox.scatter), c.layer(dbox.spineplot), c.layer(dbox.leaflet)
  ];
  var bare = /** @type {import('../../index').Bars} */ (/** @type {unknown} */ (null));
  /** @type {import('../../index').Layer} */
  var asLayer = bare;
})();
