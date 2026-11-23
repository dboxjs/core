// @ts-check
// API cases for what the guides teach: each is a function on window.API_CASES
// that draws into #chart, written the way a guide would show it. The type
// check proves each member is declared; api.spec.js proves it works.
(function () {
  'use strict';
  var dbox = window.dbox;
  var rows = [{ year: '2020', km2: 3 }, { year: '2021', km2: 5 }, { year: '2022', km2: 4 }];
  var size = { width: 600, height: 300, margin: { top: 10, right: 10, bottom: 30, left: 40 } };
  var scale = function () {
    return d3.scaleOrdinal().domain(['north', 'south', 'east']).range(['#2a78d6', '#eb6834', '#1baf7a']);
  };
  var cat = [{ k: 'south', v: 3 }, { k: 'north', v: 5 }, { k: 'east', v: 4 }];

  function bars() {
    return dbox
      .chart({
        size: size,
        xAxis: { enabled: true, scale: 'band' },
        yAxis: { enabled: true, scale: 'linear', minZero: true },
        legendEnabled: false
      })
      .bindTo('#chart');
  }

  window.API_CASES = {
    drawTwice: function () {
      var c = bars().data({ raw: rows });
      c.layer(dbox.bars).x('year').y('km2');
      c.draw();
      c.draw();
    },
    destroyThenRedraw: function () {
      var c = bars().data({ raw: rows });
      c.layer(dbox.bars).x('year').y('km2');
      c.draw();
      c.destroy();
      c.draw();
    },
    customTip: function () {
      var c = bars().data({ raw: rows });
      c.layer(dbox.bars).x('year').y('km2').tip(function (d) {
        return '<b>' + d.year + '</b>';
      });
      c.draw();
    },
    csvBars: function () {
      var c = bars().data({ csv: 'fixtures/prodes.csv' });
      c.layer(dbox.bars).x('year').y('km2');
      c.draw();
    },
    barsColorScale: function () {
      var c = bars().data({ raw: cat });
      c.layer(dbox.bars).x('k').y('v').fill('k').colors(scale());
      c.draw();
    }
  };
})();
