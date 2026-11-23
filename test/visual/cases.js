// @ts-check
/*
 * One case per chart type, drawn the way a host like Vpress drives dbox:
 * data and colours from the host, no addStyle, so what shows is dbox's own
 * default look. The same code runs against dbox 0.1.9 (?before) and the
 * current build, so the two can be compared side by side.
 *
 * Signals for the test runner: window.__drawn becomes true once the case has
 * drawn; window.__errors collects anything that went wrong.
 */
(function () {
  'use strict';
  var F = window.FIXTURES;
  var G = window.GALLERY;
  var dbox = window.dbox;
  var el = document.getElementById('chart');
  window.__errors = [];
  window.__drawn = false;
  window.addEventListener('error', function (e) {
    window.__errors.push(String(e.message));
  });

  // A categorical palette in fixed order (blue, orange, green, yellow, pink,
  // violet), and red/blue for polarity.
  var CAT = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#6250d6'];
  var RED = '#e34948';
  var BLUE = '#2a78d6';
  var RACES = ['White', 'Pardo', 'Black', 'Asian', 'Indigenous'];

  function width() {
    return Math.max(300, Math.floor(el.clientWidth));
  }
  function phone() {
    return width() < 600;
  }
  function done() {
    window.__drawn = true;
  }
  function wideByArea() {
    // R06 in the wide shape stacked bars and spineplot take: one row per region.
    var rows = {};
    F.r06.forEach(function (d) {
      var r = rows[d.area] || (rows[d.area] = { area: d.area, total: 0 });
      r[d.race] = Math.round(d.people * 100) / 100;
      r.total = Math.round((r.total + d.people) * 100) / 100;
    });
    return Object.keys(rows).map(function (k) {
      return rows[k];
    });
  }
  function key(names) {
    // The legend items a host passes (Vpress: legendOptions).
    return names.map(function (n) {
      return { name: n, active: true };
    });
  }
  /**
   * @param {Partial<dbox.ChartConfig>} extra
   * @returns {dbox.ChartConfig}
   */
  function base(extra) {
    var cfg = {
      size: {
        width: width(),
        height: phone() ? 320 : 400,
        margin: { top: 16, right: phone() ? 24 : 120, bottom: 48, left: 56 }
      },
      events: { load: done }
    };
    Object.keys(extra).forEach(function (k) {
      cfg[k] = extra[k];
    });
    return cfg;
  }

  var cases = {
    // One series, 38 years: label thinning on a dense category axis.
    columns: function () {
      var c = dbox
        .chart(
          base({
            xAxis: { enabled: true, scale: 'band', text: 'Year' },
            yAxis: { enabled: true, scale: 'linear', minZero: true, text: 'Area cleared (km²)' },
            legendEnabled: false
          })
        )
        .bindTo('#chart')
        .data({ raw: F.r01 });
      c.layer(dbox.bars).x('year').y('km2').fill('year').colors(F.r01.map(function () {
        return BLUE;
      }));
      c.draw();
    },

    // One series, sorted, long country names on the category axis.
    bars: function () {
      var rows = F.r07.slice().sort(function (a, b) {
        return a.vs_dollar_pct - b.vs_dollar_pct;
      });
      var colors = d3
        .scaleOrdinal()
        .domain(rows.map(function (d) { return d.country; }))
        .range(rows.map(function (d) { return d.vs_dollar_pct > 0 ? RED : BLUE; }));
      var cfg = base({
        xAxis: { enabled: true, scale: 'linear', minZero: false, text: '% more or less than in the US' },
        yAxis: { enabled: true, scale: 'band', text: '' },
        legendEnabled: false
      });
      cfg.size.height = phone() ? 460 : 520;
      cfg.size.margin.left = 96;
      cfg.size.margin.right = 24;
      var c = dbox.chart(cfg).bindTo('#chart').data({ raw: rows });
      c.layer(dbox.bars).y('country').x('vs_dollar_pct').fill('country').colors(colors);
      c.draw();
    },

    // Five series stacked per region.
    stacked: function () {
      var c = dbox
        .chart(
          base({
            xAxis: { enabled: true, scale: 'band', text: 'Region' },
            yAxis: { enabled: true, scale: 'linear', minZero: true, text: 'People (millions)' },
            legendEnabled: true,
            legendTitle: 'Colour or race'
          })
        )
        .bindTo('#chart')
        .data({ raw: wideByArea() })
        .legend(key(RACES));
      if (G.checkbox) c.legendType('checkbox');
      c.layer(dbox.bars).stackBy(RACES).x('area').fill('area').colors(CAT.slice(0, 5));
      c.draw();
    },

    // Five series side by side per region.
    grouped: function () {
      var c = dbox
        .chart(
          base({
            xAxis: { enabled: true, scale: 'band', text: 'Region' },
            yAxis: { enabled: true, scale: 'linear', minZero: true, text: 'People (millions)' },
            legendEnabled: true,
            legendTitle: 'Colour or race'
          })
        )
        .bindTo('#chart')
        .data({ raw: wideByArea() })
        .legend(key(RACES));
      c.layer(dbox.bars).groupBy(RACES).x('area').fill('area').colors(CAT.slice(0, 5));
      c.draw();
    },

    // Population by colour or race, then region: areas are people.
    treemap: function () {
      var c = dbox
        .chart(
          base({
            xAxis: { enabled: false },
            yAxis: { enabled: false },
            legendEnabled: false
          })
        )
        .bindTo('#chart')
        .data({ raw: F.r06.map(function (d) { return { race: d.race, area: d.area, people: d.people }; }) });
      // @ts-expect-error not maintained, so not typed
      c.layer(dbox.treemap).nestBy(['race', 'area']).size('people').colors(CAT.slice(0, 5));
      c.draw();
    },

    // Life expectancy by region: the spread within each.
    distro: function () {
      var c = dbox
        .chart(
          base({
            xAxis: { enabled: true, scale: 'band', text: 'Region' },
            yAxis: { enabled: true, scale: 'linear', minZero: false, text: 'Life expectancy (years)' },
            legendEnabled: false
          })
        )
        .bindTo('#chart')
        .data({ raw: F.r09 });
      // @ts-expect-error not maintained, so not typed
      c.layer(dbox.distro).x('region').y('life').fill('region').colors(CAT);
      c.draw();
    },

    // Each region's mix by colour or race, in percent.
    radar: function () {
      var totals = {};
      F.r06.forEach(function (d) { totals[d.area] = (totals[d.area] || 0) + d.people; });
      var rows = F.r06.map(function (d) {
        return { area: d.area, race: d.race, pct: Math.round((100 * d.people) / totals[d.area]) };
      });
      var c = dbox
        .chart(base({ xAxis: { enabled: false }, yAxis: { enabled: false }, legendEnabled: false }))
        .bindTo('#chart')
        .data({ raw: rows });
      // @ts-expect-error not maintained, so not typed
      c.layer(dbox.radar).polygonsFrom('area').axesFrom('race').valuesFrom('pct').colors(CAT.slice(0, 5));
      c.draw();
    },

    // Two lines over a century.
    timeline: function () {
      var c = dbox
        .chart(
          base({
            xAxis: { enabled: true, scale: 'time', text: 'First day of the Congress' },
            yAxis: { enabled: true, scale: 'linear', minZero: false, text: 'Median age (years)' },
            legendEnabled: false
          })
        )
        .bindTo('#chart')
        .data({ raw: F.r08 });
      var tl = c
        .layer(dbox.timeline)
        .series(G.emptySeries ? ['Senate', 'House', 'Filtered out'] : ['Senate', 'House'])
        .x('date')
        .colors(d3.scaleOrdinal().domain(['Senate', 'House']).range([BLUE, '#eb6834']));
      if (tl.labels) tl.labels(G.labels ? 'all' : 'last');
      c.draw();
    },

    // Warming stripes: one cell per year, decades by year-in-decade.
    heatmap: function () {
      var c = dbox
        .chart(
          base({
            size: {
              width: width(),
              height: phone() ? 260 : 300,
              margin: { top: 4, right: 0, bottom: 30, left: 34 }
            },
            xAxis: { enabled: false },
            yAxis: { enabled: false },
            legendEnabled: false
          })
        )
        .bindTo('#chart')
        .data({ raw: F.r03 });
      var hm = c
        .layer(dbox.heatmap)
        .x('decade')
        .y('yr')
        .fill('anomaly')
        .colorLegend('°C vs 1961–1990')
        .sortBy({ x: 'asc', y: 'desc' })
        .colors(['#184f95', '#86b6ef', '#f0efec', '#f29b8f', '#b3261e']);
      if (hm.colorScale) hm.colorScale('diverging', { midpoint: 0 });
      if (G.labels && hm.labels) hm.labels(true);
      c.draw();
    },

    // 165 countries, six regions.
    scatter: function () {
      var c = dbox
        .chart(
          base({
            xAxis: { enabled: true, scale: 'linear', minZero: true, text: 'GDP per person (2011 international $)' },
            yAxis: { enabled: true, scale: 'linear', minZero: false, text: 'Life expectancy (years)' },
            legendEnabled: true,
            legendTitle: 'Region'
          })
        )
        .bindTo('#chart')
        .data({ raw: F.r09 })
        .legend(key(['Africa', 'Asia', 'Europe', 'North America', 'Oceania', 'South America']));
      c.layer(dbox.scatter).x('gdp').y('life').fill('region').figure().colors(CAT);
      c.draw();
    },

    // 100% stacked: each region's width is its population.
    spineplot: function () {
      var c = dbox
        .chart(
          base({
            xAxis: { enabled: true, scale: 'linear', text: '' },
            yAxis: { enabled: true, scale: 'linear', text: '' },
            legendEnabled: true,
            legendTitle: 'Colour or race'
          })
        )
        .bindTo('#chart')
        .data({ raw: wideByArea() })
        .legend(key(RACES));
      c.layer(dbox.spineplot)
        .stackBy(RACES)
        .fill('key')
        .value('total')
        .category('area')
        .colors(CAT.slice(0, 5));
      c.draw();
    },

    // Choropleth of Mexico's 32 states (Vpress draws maps with this layer).
    map: function () {
      var w = width();
      var h = phone() ? 360 : 480;
      var wrap = d3.select('#chart').append('div').attr('id', 'leaflet-wrapper')
        .style('width', w + 'px').style('height', h + 'px');
      var c = dbox
        .chart({
          size: { width: w, height: h, margin: { top: 0, right: 0, bottom: 0, left: 0 } },
          bindTo: 'leaflet-wrapper',
          xAxis: { enabled: false },
          yAxis: { enabled: false },
          map: {
            topojson: {
              url: 'vendor/mx-states.json',
              center: [23.6, -102.5],
              objects: ['states'],
              zoom: phone() ? 4 : 5,
              maxZoom: 10,
              minZoom: 3,
              parser: function (d) {
                return d.properties.state_code;
              },
              id: function (d) {
                return 'estado-' + d.id;
              }
            },
            formatLegend: function (n) {
              return d3.format(',')(n);
            }
          },
          events: { load: done }
        })
        .data({ raw: F.r10 });
      c.layer(dbox.leaflet)
        .id('inegi')
        .fill('usd_m')
        .opacity(0.9)
        .colors(['#cfe2fb', '#86b6ef', '#4a93e8', '#2a78d6', '#184f95'])
        .colorLegend('Remittances, US$ millions');
      c.draw();
      // Leaflet fires no dbox load event; done once the states are drawn.
      var tries = 0;
      (function poll() {
        if (document.querySelectorAll('#leaflet-wrapper path.leaflet-interactive').length >= 32 || tries++ > 50) {
          setTimeout(done, 300);
        } else {
          setTimeout(poll, 100);
        }
      })();
      return wrap;
    }
  };

  var fn = cases[G.chart];
  if (!fn) {
    window.__errors.push('unknown case ' + G.chart);
    return;
  }
  // Draw again in the same container (a host redrawing after a change).
  window.__redraw = function () {
    window.__drawn = false;
    el.innerHTML = '';
    fn();
    setTimeout(done, 1500);
  };
  try {
    fn();
  } catch (e) {
    window.__errors.push(G.chart + ': ' + e.message);
    console.error(e);
  }
  // Charts that never fire the load event still count as drawn after a beat.
  setTimeout(done, 2000);
  window.GALLERY_CASES = Object.keys(cases);
})();
