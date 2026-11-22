import Helper from './helper.js';

import * as d3 from 'd3';
import * as _ from 'lodash';

/**
 * Dbox Chart core
 */

/**
 * Colour tokens. Every colour dbox draws for its own chrome (text, axes, grid,
 * the surface behind marks) is a CSS custom property with a fallback derived
 * from the host's text colour, so a chart takes the page's colours and theme
 * with no configuration, and a host restyles it by setting the variables:
 *
 *   --dbox-text, --dbox-text-secondary, --dbox-text-muted,
 *   --dbox-axis, --dbox-grid, --dbox-surface
 *
 * They are applied with `style`, never as presentation attributes: an SVG
 * attribute cannot resolve var(), and a host stylesheet can still override a
 * class rule.
 */
export var TOKENS = {
  text: 'var(--dbox-text, currentColor)',
  textSecondary:
    'var(--dbox-text-secondary, color-mix(in srgb, currentColor 72%, transparent))',
  textMuted:
    'var(--dbox-text-muted, color-mix(in srgb, currentColor 64%, transparent))',
  axis: 'var(--dbox-axis, color-mix(in srgb, currentColor 30%, transparent))',
  grid: 'var(--dbox-grid, color-mix(in srgb, currentColor 11%, transparent))',
  surface: 'var(--dbox-surface, Canvas)',
};

/**
 * The default look: the host's typeface (SVG text inherits it), 400 for
 * labels and values, 600 for chart titles only, a size scale where an axis
 * title is never smaller than its tick labels, 1 px axes, and solid hairline
 * gridlines on the value axis only.
 * @returns {Object} a fresh style object
 */
export function defaultStyle() {
  return {
    chart: {
      backgroundColor: {
        color: 'transparent',
      },
    },
    title: {
      textColor: TOKENS.text,
      fontSize: '14px',
      fontWeight: 600,
      textAlign: 'left',
      hr: {
        enabled: false,
        borderWidth: '1px',
        borderColor: TOKENS.grid,
      },
    },
    legend: {
      position: 'bottom',
      figure: 'rect',
      text: {
        textColor: TOKENS.textSecondary,
        fontSize: '13px',
        fontWeight: 400,
      },
    },
    tooltip: {
      backgroundColor: 'var(--dbox-tooltip-bg, Canvas)',
      opacity: 1,
      text: {
        textColor: 'var(--dbox-tooltip-text, CanvasText)',
        fontColor: 'var(--dbox-tooltip-text, CanvasText)',
        fontSize: '13px',
        fontWeight: 400,
        textAlign: 'left',
        fontFamily: 'inherit',
        padding: '8px 10px',
      },
      border: {
        color: TOKENS.grid,
        radius: '8px',
        width: '1px',
      },
    },
    yAxis: {
      enabled: true,
      axis: {
        strokeWidth: 1,
        strokeColor: TOKENS.axis,
        strokeOpacity: 0,
        paddingTick: 0,
      },
      ticks: {
        strokeWidth: 1,
        strokeColor: TOKENS.grid,
        grid: 'straight',
        opacity: 1,
      },
      labels: {
        fontSize: 12,
        fontWeight: 400,
        textColor: TOKENS.textMuted,
        textAnchor: 'end',
      },
      title: {
        fontSize: 13,
        fontWeight: 400,
        textColor: TOKENS.textSecondary,
        textAnchor: 'middle',
      },
    },
    xAxis: {
      enabled: true,
      axis: {
        strokeWidth: 1,
        strokeColor: TOKENS.axis,
        strokeOpacity: 1,
        paddingTick: 4,
      },
      ticks: {
        strokeWidth: 1,
        strokeColor: TOKENS.axis,
      },
      labels: {
        fontSize: 12,
        fontWeight: 400,
        textColor: TOKENS.textMuted,
        textAnchor: 'middle',
      },
      title: {
        fontSize: 13,
        fontWeight: 400,
        textColor: TOKENS.textSecondary,
        textAnchor: 'middle',
      },
    },
  };
}

/**
 * A host's style merged over the defaults, so a host sets only what it wants
 * to change. (Until now the host's object replaced the defaults whole, and
 * any key it left out was undefined.)
 * @param {Object} [style]
 * @returns {Object}
 */
export function mergeStyle(style) {
  return _.merge(defaultStyle(), style || {});
}

/**
 * Creates a chart type object
 * @constructor
 * @param {Object} config - Object with params to set chart size, xAxis and yAxis properties
 */

/**
 * The rendered height of a line of text in the page's font, measured off
 * screen (16 when there is no document, e.g. on a server).
 * @param {string} text
 * @param {number|string} fontSize
 * @returns {number}
 */
function measureTextHeight(text, fontSize) {
  if (typeof document === 'undefined' || !document.body) return 16;
  var ns = 'http://www.w3.org/2000/svg';
  var svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('style', 'position:absolute;visibility:hidden;width:0;height:0;overflow:hidden');
  var t = document.createElementNS(ns, 'text');
  t.setAttribute('font-size', fontSize);
  t.textContent = text;
  svg.appendChild(t);
  document.body.appendChild(svg);
  var h = 16;
  try {
    h = t.getBBox().height || 16;
  } catch (e) {
    h = 16;
  }
  document.body.removeChild(svg);
  return h;
}

/**
 * dbox's default tooltip: a light card in the page's font that follows the
 * theme (Canvas/CanvasText, or the --dbox-tooltip-* tokens). Injected once,
 * inside :where() so any host rule for .d3-tip wins without !important.
 */
function injectTooltipStyle() {
  if (typeof document === 'undefined' || document.getElementById('dbox-tooltip-style')) return;
  var style = document.createElement('style');
  style.id = 'dbox-tooltip-style';
  style.textContent =
    ':where(.d3-tip){background:var(--dbox-tooltip-bg,Canvas);color:var(--dbox-tooltip-text,CanvasText);' +
    'border:1px solid var(--dbox-tooltip-border,color-mix(in srgb,currentColor 15%,transparent));' +
    'border-radius:6px;padding:8px 10px;font-family:inherit;font-size:13px;line-height:1.4;' +
    'font-weight:400;box-shadow:0 4px 16px rgba(0,0,0,.12);pointer-events:none;z-index:1000;max-width:280px}';
  (document.head || document.documentElement).appendChild(style);
}

export default function Chart(config) {
  var Chart = {};
  injectTooltipStyle();
  // Internet Explorer 6-11
  var isIE;
  try {
    isIE = /*@cc_on!@*/ false || (document && !!document.documentMode);
  } catch (err) {
    isIE = false;
  }
  // Edge 20+
  var isEdge;
  try {
    isEdge = !isIE && window && !!window.StyleMedia;
  } catch (err) {
    isEdge = false;
  }

  /**
   * Initialize chart object configuration
   * @param {Object} config - Object with params to configure the chart (developer's configure)
   */
  Chart.init = function (config) {
    var vm = this;

    /**
     * Set default size and default margins
     * for chart container (SVG)
     */
    var defaultConfig = {
      size: {
        width: 800,
        height: 600,
        margin: {
          left: 0,
          right: 0,
          top: 0,
          bottom: 0,
        },
      },
    };

    /**
     * Clone recursively the config object if it has content.
     * Keep default configuration in other case.
     */
    vm._config = config ? _.cloneDeep(config) : defaultConfig;

    if (vm._config.xAxis) {
      vm._config.xAxis.axis = 'xAxis';
      /**
       * @deprecated Allow to use general config if axis-based is not especified
       */
      if (
        vm._config.xAxis.decimals === undefined &&
        vm._config.decimals !== undefined
      ) {
        vm._config.xAxis.decimals = vm._config.decimals;
      }
      if (
        vm._config.xAxis.formatPreffix === undefined &&
        vm._config.formatPreffix !== undefined
      ) {
        vm._config.xAxis.formatPreffix = vm._config.formatPreffix;
      }
      if (
        vm._config.xAxis.formatSuffix === undefined &&
        vm._config.formatSuffix !== undefined
      ) {
        vm._config.xAxis.formatSuffix = vm._config.formatSuffix;
      }
    }
    if (vm._config.yAxis) {
      vm._config.yAxis.axis = 'yAxis';
      /**
       * @deprecated Allow to use general config if axis-based is not especified
       */
      if (
        vm._config.yAxis.decimals === undefined &&
        vm._config.decimals !== undefined
      ) {
        vm._config.yAxis.decimals = vm._config.decimals;
      }
      if (
        vm._config.yAxis.formatPreffix === undefined &&
        vm._config.formatPreffix !== undefined
      ) {
        vm._config.yAxis.formatPreffix = vm._config.formatPreffix;
      }
      if (
        vm._config.yAxis.formatSuffix === undefined &&
        vm._config.formatSuffix !== undefined
      ) {
        vm._config.yAxis.formatSuffix = vm._config.formatSuffix;
      }
    }
    // Initialize data array
    vm._data = [];

    // Define margin sizes and styles
    // A y axis title goes above the axis when the left margin can't hold
    // it, so keep room for it there (on dbox's own copy of the margins: the
    // host's object is left as it is).
    if (vm._config.yAxis && vm._config.yAxis.enabled !== false && vm._config.yAxis.text) {
      // The room the title needs: its measured height in the page's font,
      // plus the gap above the top tick label.
      var needed =
        Math.ceil(
          measureTextHeight(vm._config.yAxis.text, mergeStyle(vm._config.addStyle).yAxis.title.fontSize)
        ) + 10;
      if (vm._config.size.margin.top < needed) {
        vm._config.size = Object.assign({}, vm._config.size, {
          margin: Object.assign({}, vm._config.size.margin, { top: needed }),
        });
      }
    }
    vm._margin = vm._config.size.margin;
    vm._addStyle = mergeStyle(vm._config.addStyle);

    // Define width and height
    vm._width = vm._config.size.width - vm._margin.left - vm._margin.right;
    vm._height = vm._config.size.height - vm._margin.top - vm._margin.bottom;
    vm._svg = '';
    vm._scales = {};
    vm._axes = {};

    // Public
    vm.layers = [];

    // Helper data/functions for layers to use
    vm.helper = Helper.bind(vm)();
  };

  //------------------------
  // User
  /**
   * User can set config object using this method
   * @param {Object} config - Objec with params to configure the chart (user's configure)
   */
  Chart.config = function (config) {
    var vm = this;
    vm._config = _.cloneDeep(config);
    return vm;
  };

  /**
   * User can set size of the chart using this method
   * @param {object} sizeObj - Size object
   * @param {number} [sizeObj.height] - Height of the chart
   * @param {number} [sizeObj.width] - Width of the chart
   * @param {object} [sizeObj.margin] - Margins of the chart
   * @param {number} [sizeObj.margin.top] - Margin top of the chart
   * @param {number} [sizeObj.margin.right] - Margin right of the chart
   * @param {number} [sizeObj.margin.bottom] - Margin bottom of the chart
   * @param {number} [sizeObj.margin.left] - Margin left of the chart
   */
  Chart.size = function (sizeObj) {
    var vm = this;
    if (sizeObj) {
      if (sizeObj.margin) {
        if (!Number.isNaN(+sizeObj.margin.left)) {
          vm._config.size.margin.left = sizeObj.margin.left;
          vm._margin.left = sizeObj.margin.left;
        }
        if (!Number.isNaN(+sizeObj.margin.right)) {
          vm._config.size.margin.right = sizeObj.margin.right;
          vm._margin.right = sizeObj.margin.right;
        }
        if (!Number.isNaN(+sizeObj.margin.top)) {
          vm._config.size.margin.top = sizeObj.margin.top;
          vm._margin.top = sizeObj.margin.top;
        }
        if (!Number.isNaN(+sizeObj.margin.bottom)) {
          vm._config.size.margin.bottom = sizeObj.margin.bottom;
          vm._margin.bottom = sizeObj.margin.bottom;
        }
      }
      if (!Number.isNaN(+sizeObj.width)) {
        vm._config.size.width = sizeObj.width;
        vm._width = sizeObj.width;
      }
      if (!Number.isNaN(+sizeObj.height)) {
        vm._config.size.height = sizeObj.height;
        vm._height = sizeObj.height;
      }
    }
    return vm;
  };

  /**
   * User can set a personalized style object
   * @param {object} stylesObj
   */
  Chart.addStyle = function (stylesObj) {
    var vm = this;
    vm._addStyle = mergeStyle(stylesObj);
    return vm;
  };

  /**
   * Set if background grid is enabled and should be drawn
   * @param {boolean} enabled - Grid status
   */
  Chart.grid = function (enabled) {
    var vm = this;
    vm._config.grid = enabled ? true : false;
    return vm;
  };

  /**
   * Set selector of HTML node to embed the whole chart
   * @param {string} selector - HTML node selector
   */
  Chart.bindTo = function (selector) {
    var vm = this;
    vm._config.bindTo = selector;
    return vm;
  };

  /**
   * Set data to be used in chart
   * @param {Object[]} data - Data structure to be used
   */
  Chart.data = function (data) {
    var vm = this;
    if (vm._config.data !== undefined) {
      vm._config.data = Object.assign({}, vm._config.data, data);
    } else {
      vm._config.data = data;
    }
    return vm;
  };

  /**
   * Set configuration for legend
   * @param {Object} legend - Legend configuration
   */
  Chart.legend = function (legend) {
    var vm = this;
    vm._config.legend = legend;
    return vm;
  };

  Chart.legendType = function (legendType) {
    var vm = this;
    vm._config.legendType = legendType;
    return vm;
  };

  /**
   * Text shown under a legend that scrolls, in the page's language. None by
   * default (it used to be a hard-coded Spanish "Desplázate con el cursor").
   * @param {string} text
   */
  Chart.legendScrollHint = function (text) {
    var vm = this;
    vm._config.legendScrollHint = text;
    return vm;
  };

  Chart.legendTitle = function (legendTitle) {
    var vm = this;
    vm._config.legendTitle = legendTitle;
    return vm;
  };

  Chart.layer = function (_layer, _config) {
    var vm = this;
    var layer;
    var config = _config ? _config : vm._config;
    if (_layer === undefined && _layer === null) {
      /** @todo Throw Error */
    } else {
      layer = _layer(config, vm.helper);
      vm.layers.push(layer);
      // .end() closes a layer's chain and goes back to the chart, so one
      // chain can run to .draw(): chart.layer(dbox.bars).x('k').end().draw().
      // The README has always taught it; the 0.2 layers didn't have it.
      if (typeof layer.end !== 'function') {
        layer.end = function () {
          return vm;
        };
      }
      return layer;
    }
  };

  Chart.getLayer = function (layerIndex) {
    var vm = this;
    return vm.layers[layerIndex];
  };

  Chart.draw = function () {
    var vm = this,
      q;
    vm._scales = vm.scales();
    // vm._axes   = vm.axes(); // CALL THE AXES AFTER DATA LOADING IN ORDER TO UPDATE THE DOMAINS OF THE SCALES

    q = vm.loadData();

    q.awaitAll(function (error, results) {
      if (error) throw error;

      if (Array.isArray(results) && results.length === 1) {
        vm._data = results[0];
      } else {
        vm._data = results;
      }

      vm.initLayers();
      vm.drawSVG();

      /** @todo ONE MAIN AXES THEN ADD THE POSSIBILITY FOR THE LAYER TO OVERRIDE */
      vm._axes = vm.axes();
      vm.drawAxes();
      if (vm._plainLegendBox) legendBelowWhenNarrow.call(vm, vm._plainLegendBox);

      // Draw layers after axes
      vm.drawLayers();

      // Trigger load chart event
      if (vm._config.events && vm._config.events.load) {
        vm.dispatch.on('load.chart', vm._config.events.load(vm));
      }
    });
    return vm;
  };

  //----------------------
  // Helper functions
  Chart.scales = function () {
    var vm = this;

    var scales = {};
    // xAxis scale
    if (vm._config.xAxis && vm._config.xAxis.scale) {
      switch (vm._config.xAxis.scale) {
        case 'linear':
          scales.x = d3.scaleLinear().range([0, vm._width]);
          break;

        case 'time':
          scales.x = d3.scaleTime().range([0, vm._width]);
          break;

        case 'ordinal':
          scales.x = d3.scaleOrdinal().range([0, vm._width], 0.1);
          break;

        case 'band':
          scales.x = d3.scaleBand().rangeRound([0, vm._width]).padding(0.1);
          break;

        case 'quantile':
          scales.x = d3.scaleOrdinal().range([0, vm._width], 0.1);

          scales.q = d3
            .scaleQuantile()
            .range(d3.range(vm._config.xAxis.buckets));
          break;

        default:
          scales.x = d3.scaleLinear().range([0, vm._width]);
          break;
      }
    } else {
      scales.x = d3.scaleLinear().range([0, vm._width]);
    }

    // yAxis scale
    if (vm._config.yAxis && vm._config.yAxis.scale) {
      switch (vm._config.yAxis.scale) {
        case 'linear':
          scales.y = d3.scaleLinear().range([vm._height, 0]);
          break;

        case 'time':
          scales.y = d3.scaleTime().range([vm._height, 0]);
          break;

        case 'ordinal':
          scales.y = d3.scaleOrdinal().range([vm._height, 0], 0.1);
          break;

        case 'band':
          scales.y = d3.scaleBand().rangeRound([vm._height, 0]).padding(0.1);
          break;

        case 'quantile':
          scales.y = d3.scaleOrdinal().range([0, vm._width], 0.1);

          scales.q = d3
            .scaleQuantile()
            .range(d3.range(vm._config.yAxis.buckets));
          break;

        default:
          scales.y = d3.scaleLinear().range([vm._height, 0]);
          break;
      }
    } else {
      scales.y = d3.scaleLinear().range([vm._height, 0]);
    }

    scales.color = d3.scaleOrdinal(d3.schemeCategory10);
    if (vm._config.legend && vm._config.legend.length > 0) {
      scales.color.domain(vm._config.legend.map((o) => o.name));
    }

    return scales;
  };

  Chart.setScales = function () {};

  Chart.axes = function () {
    var vm = this,
      axes = {};
    axes.x = d3.axisBottom(vm._scales.x);
    axes.y = d3.axisLeft(vm._scales.y);

    // Remove corners in axis line
    axes.x.tickSizeOuter(0);
    axes.y.tickSizeOuter(0);

    // Replaced with *addStyle -check
    if (
      vm._config.xAxis &&
      vm._config.xAxis.ticks &&
      vm._config.xAxis.ticks.enabled === true &&
      vm._config.xAxis.ticks.style
    ) {
      switch (vm._config.xAxis.ticks.style) {
        case 'straightLine':
          axes.x.tickSize(-vm._height, 0);
          break;
        case 'dashLine':
          axes.x.tickSize(-vm._width, 0);
          break;
      }
    }
    // addStyle
    if (vm._addStyle.xAxis.ticks.grid) {
      switch (vm._addStyle.xAxis.ticks.grid) {
        case 'straight':
          axes.y.tickSize(-vm._width, 0);
          break;
        case 'dashed':
          axes.y.tickSize(-vm._width, 0);
          break;
      }
    }

    if (
      vm._config.xAxis &&
      vm._config.xAxis.ticks &&
      vm._config.xAxis.ticks.ticks
    ) {
      axes.x.ticks(vm._config.xAxis.ticks.ticks);
    }

    if (
      vm._config.xAxis &&
      vm._config.xAxis.ticks &&
      vm._config.xAxis.ticks.values
    ) {
      axes.x.tickValues(vm._config.xAxis.ticks.values);
    }

    if (
      vm._config.xAxis &&
      vm._config.xAxis.ticks &&
      vm._config.xAxis.scale === 'linear'
    ) {
      vm._scales.x.domain()[1];
      axes.x.tickFormat(vm.helper.utils.format(vm._config.xAxis, true));
    }
    if (
      vm._config.xAxis &&
      vm._config.xAxis.ticks &&
      vm._config.xAxis.ticks.format
    ) {
      axes.x.tickFormat(vm._config.xAxis.ticks.format);
    }

    // Replaced with *addStyle -check
    if (
      vm._config.yAxis &&
      vm._config.yAxis.ticks &&
      vm._config.yAxis.ticks.enabled === true &&
      vm._config.yAxis.ticks.style
    ) {
      switch (vm._config.yAxis.ticks.style) {
        case 'straightLine':
          axes.y.tickSize(-vm._width, 0);
          break;
        case 'dashLine':
          axes.y.tickSize(-vm._width, 0);
          break;
      }
    }
    // addStyle
    if (vm._addStyle.yAxis.ticks.grid) {
      switch (vm._addStyle.yAxis.ticks.grid) {
        case 'straight':
          axes.y.tickSize(-vm._width, 0);
          break;
        case 'dashed':
          axes.y.tickSize(-vm._width, 0);
          break;
      }
    }
    if (
      vm._config.yAxis &&
      vm._config.yAxis.ticks &&
      vm._config.yAxis.scale === 'linear'
    ) {
      axes.y.tickFormat(vm.helper.utils.format(vm._config.yAxis, true));
    }
    if (
      vm._config.yAxis &&
      vm._config.yAxis.ticks &&
      vm._config.yAxis.ticks.format
    ) {
      axes.y.tickFormat(vm._config.yAxis.ticks.format);
    }
    if (
      vm._config.yAxis &&
      vm._config.yAxis.ticks &&
      vm._config.yAxis.ticks.ticks
    ) {
      axes.y.ticks(vm._config.yAxis.ticks.ticks);
    }
    return axes;
  };

  Chart.loadData = function () {
    var vm = this;
    var q;

    if (vm._config.data.tsv) {
      q = d3.queue().defer(d3.tsv, vm._config.data.tsv);
    }

    if (vm._config.data.json) {
      q = d3.queue().defer(d3.json, vm._config.data.json);
    }

    if (vm._config.data.csv) {
      q = d3.queue().defer(d3.csv, vm._config.data.csv);
    }

    if (vm._config.data.raw) {
      q = d3.queue().defer(vm.mapData, vm._config.data.raw);
    }

    if (
      vm._config.map &&
      vm._config.map.topojson &&
      vm._config.map.topojson.url
    ) {
      q.defer(d3.json, vm._config.map.topojson.url);
    }

    return q;
  };

  Chart.initLayers = function () {
    var vm = this;
    vm.layers.forEach(function (ly) {
      ly.data(vm._data).scales();

      /** @todo validate domains from multiple layers */
      vm._scales = ly._scales;
    });
  };

  Chart.drawSVG = function () {
    var vm = this;

    // Remove any previous svg
    d3.select(vm._config.bindTo).select('svg').remove();
    d3.select(vm._config.bindTo).html('');

    // A key placed by an earlier draw is not this draw's.
    vm._plainLegendBox = null;

    // Add the css template class
    if (vm._config.template) {
      d3.select(vm._config.bindTo).classed(vm._config.template, true);
    }

    // Add title to the chart
    if (vm._config && vm._config.title) {
      d3.select(vm._config.bindTo)
        .append('div')
        .attr('class', 'chart-title')
        .html(vm._config.title)
        .style('display', 'flex')
        .style('justify-content', 'center')
        .style('align-items', 'center')
        .style('font-size', vm._addStyle.title.fontSize)
        .style('font-weight', vm._addStyle.title.fontWeight)
        .style('color', vm._addStyle.title.textColor)
        .style('text-align', vm._addStyle.title.textAlign);

      if (vm._addStyle.title.hr.enabled) {
        d3.select(vm._config.bindTo)
          .append('hr')
          .attr('class', 'hr-title')
          .style('width', '80%')
          .style('margin-left', '10%')
          .style('margin-top', '0.5em')
          .style('border-width', vm._addStyle.title.hr.borderWidth)
          .style('border-color', vm._addStyle.title.hr.borderColor);
      }
    }

    // Add Legend to the chart
    /** @todo PASS THE STYLES TO DBOX.CSS */
    /** @todo ALLOW DIFFERENT POSSITIONS FOR THE LEGEND */
    if (
      vm._config.legend &&
      vm._config.legend.enabled === true &&
      vm._config.legend.position === 'top'
    ) {
      var legend = d3
        .select(vm._config.bindTo)
        .append('div')
        .attr('class', 'chart-legend-top');

      var html = '';
      html +=
        '<div style="background-color:#E2E2E1;text-align:center;height: 40px;margin: 0px 15px">';
      vm._config.legend.categories.forEach(function (c) {
        html +=
          '<div class="dbox-legend-category-title" style="margin:0 20px;"><span class="dbox-legend-category-color" style="background-color:' +
          c.color +
          ';"> </span><span style="height: 10px;float: left;margin: 10px 5px 5px 5px;border-radius: 50%;">' +
          c.title +
          '</span></div>';
      });
      html += '</div>';
      legend.html(html);
    }

    const width = vm._width + vm._margin.left + vm._margin.right;
    const height = vm._height + vm._margin.top + vm._margin.bottom;
    // Create the svg
    vm._fullSvg = d3
      .select(vm._config.bindTo)
      .append('svg')
      .style(
        'font-size',
        vm._config.chart
          ? vm._config.chart['font-size']
            ? vm._config.chart['font-size']
            : '12px'
          : '12px'
      )
      .attr('width', width)
      .attr('height', height)
      .attr('viewBox', `0 0 ${width} ${height}`);

    // Halos, rings and hairlines are drawn in the page's surface colour,
    // read on every draw and set on this SVG (see helper.ensureSurface).
    vm.helper.utils.ensureSurface(d3.select(vm._config.bindTo).node(), vm._fullSvg.node());

    vm._svg = vm._fullSvg
      .append('g')
      .attr(
        'transform',
        'translate(' + vm._margin.left + ',' + vm._margin.top + ')'
      );

    //Apply background color

    d3.select(vm._config.bindTo + ' svg').style(
      'background-color',
      vm._addStyle.chart.backgroundColor.color
    );

    // Legend for average lines
    /*
    d3.select(vm._config.bindTo).append('div')
      .attr('class', 'chart-legend-bottom');
    if (vm._config.plotOptions && vm._config.plotOptions.bars
      && vm._config.plotOptions.bars.averageLines && Array.isArray(vm._config.plotOptions.bars.averageLines)
      && vm._config.plotOptions.bars.averageLines.length >0 ){

      d3.select(vm._config.bindTo).append('div')
        .attr('class', 'container-average-lines')
        .append('div')
          .attr('class', 'legend-average-lines')
        .html('Average Lines Controller')
    }
    */

    if (
      vm._config.hasOwnProperty('legend') &&
      vm._config.legendEnabled === true
    ) {
      vm.drawLegend();
    }
  };

  Chart.drawLayers = function () {
    var vm = this;
    vm.layers.forEach(function (ly) {
      ly.draw();
    });
  };

  /**
   * Draw chart legends section
   */
  Chart.drawLegend = function () {
    // Reference to chart object
    var vm = this,
      legendBox,
      virtualScroller,
      legendX = vm._config.size.width - vm._config.size.margin.right + 10,
      marginTop = vm._config.size.margin.top + 10;
    // A single series needs no key: the title names it (#75). A host that
    // asks for checkboxes (to filter) still gets them.
    if (
      vm._config.legendType !== 'checkbox' &&
      Array.isArray(vm._config.legend) &&
      vm._config.legend.length < 2
    ) {
      return;
    }
    // Set color domain
    if (!vm._scales.color && vm._config.colors) {
      vm._scales.color = d3.scaleOrdinal(vm._config.colors);
    }
    if (vm._config.legend && vm._config.legend.length > 0) {
      vm._scales.color.domain(vm._config.legend.map((o) => o.name));
    }
    // Create information tips for each legend
    // d3-tip adds no class: without one these drew as bare text.
    const legendTip = vm.helper.utils.d3.tip().attr('class', 'd3-tip title-tip').html((d) => {
      return '<div class="title-tip">' + (d.name || d) + '</div>';
    });
    vm._fullSvg.call(legendTip);

    // Draw legend, defaults to right
    legendBox = vm._fullSvg
      .append('g')
      .attr('class', 'legendBox')
      .attr('transform', 'translate(' + legendX + ', ' + marginTop + ')')
      .attr('width', vm._width)
      .attr('height', vm._height);
    // Add legends title (on top of legendBox)
    if (vm._config.legendTitle) {
      legendBox
        .append('g')
        .attr('width', '150px')
        .append('text')
        .attr('class', 'legend-title')
        .attr('x', 5)
        .style('font-weight', 600)
        .style('fill', TOKENS.text)
        .text(vm._config.legendTitle);
      // Wrap legend title if text size exceeds 70% of container
      let lWidth = vm._config.size.margin.right;
      var text = d3.selectAll('.legend-title'),
        words = text.text().split(/\s+/).reverse(),
        word,
        line = [],
        lineNumber = 1,
        lineHeight = 1.1, // ems
        y = text.attr('y'),
        dy = 0,
        tspan = text
          .text(null)
          .append('tspan')
          .attr('x', 0)
          .attr('y', y)
          .attr('dy', dy + 'em');
      while ((word = words.pop())) {
        line.push(word);
        tspan.text(line.join(' '));
        if (tspan.node().getComputedTextLength() > lWidth) {
          line.pop();
          tspan.text(line.join(' '));
          line = [word];
          ++lineNumber;
          tspan = text
            .append('tspan')
            .attr('x', -6)
            .attr('y', y)
            .attr('dy', lineHeight + 'em')
            .text(word);
        }
      }
    }

    // Label width
    let lbWidth = vm._config.size.margin.right * 0.8;
    if (vm._config.legendType === 'checkbox') {
      // Size and position of every checkbox
      let size = 18,
        x = 0,
        y = 0,
        rx = 2,
        ry = 2,
        markStrokeWidth = 3;

      vm._scales.color.domain(vm._config.legend.map((o) => o.name));

      var legendEnter = function (legendCheck) {
        legendCheck
          .append('rect')
          .attr('width', size)
          .attr('height', size)
          .attr('x', x)
          .attr('rx', rx)
          .attr('ry', ry)
          .attr('fill-opacity', 1);
        let coordinates = [
          {
            x: x + size / 8,
            y: y + size / 2,
          },
          {
            x: x + size / 2.2,
            y: y + size - size / 4,
          },
          {
            x: x + size - size / 8,
            y: y + size / 10,
          },
        ];

        let line = d3
          .line()
          .x(function (d) {
            return d.x;
          })
          .y(function (d) {
            return d.y;
          });

        // Mark (inside checkbox)
        legendCheck
          .append('path')
          .attr('d', line(coordinates))
          .attr('stroke-width', markStrokeWidth)
          .attr('stroke', 'white')
          .attr('fill', 'none')
          .attr('class', 'mark')
          .property('checked', function (d) {
            // External function call. It must be after all the internal code; allowing the user to overide
            return d.active;
          })
          .attr('opacity', function () {
            if (d3.select(this).property('checked')) {
              return 1;
            } else {
              return 0;
            }
          });

        legendCheck
          .append('text')
          .attr('class', 'labelText')
          .attr('x', 20)
          .attr('y', 9)
          .attr('dy', '.35em')
          .attr('text-anchor', 'start');

        legendCheck.select('rect').attr('fill', function (d) {
          return vm._scales.color(d.name);
        });

        legendCheck.select('text').text(function (d) {
          // External function call. It must be after all the internal code; allowing the user to overide
          // External function call. It must be after all the internal code; allowing the user to overide
          // External function call. It must be after all the internal code; allowing the user to overide
          return d.name;
        });

        // Cut label text if text size exceeds 80% of container
        legendCheck.selectAll('text').each(function (d) {
          if (typeof d.name === 'string') {
            // getComputedTextLenght: Returns a float representing the computed length for the text within the element.
            if (this.getComputedTextLength() > lbWidth) {
              d3.select(this)
                .attr('title', d.name)
                .on('mouseover', legendTip.show)
                .on('mouseout', legendTip.hide);
              vm.helper.utils.fitWords(this, lbWidth);
            } else {
              return d;
            }
          }
        });
      }; // legendEnter ends

      // Let scroll legendBox from anywhere inside g container
      legendBox
        .append('rect')
        .attr('class', 'legendBoxBackground')
        .attr('width', '160px')
        .attr('height', '90%')
        .attr('transform', 'translate(0,0)')
        .style('fill', 'transparent');

      var legendUpdate = function (legendCheck) {
        legendCheck.select('rect').attr('fill', function (d) {
          return vm._scales.color(d.name);
        });

        legendCheck.select('text').text(function (d) {
          // External function call. It must be after all the internal code; allowing the user to overide
          // External function call. It must be after all the internal code; allowing the user to overide
          // External function call. It must be after all the internal code; allowing the user to overide
          return d.name;
        });

        legendCheck.selectAll('text').each(function (d) {
          if (typeof d.name === 'string') {
            // getComputedTextLenght: Returns a float representing the computed length for the text within the element.
            if (this.getComputedTextLength() > lbWidth) {
              d3.select(this)
                .attr('title', d.name)
                .on('mouseover', legendTip.show)
                .on('mouseout', legendTip.hide);
              vm.helper.utils.fitWords(this, lbWidth);
            } else {
              return d;
            }
          }
        });
      };

      var legendExit = function (legendCheck) {};

      virtualScroller = vm.helper.utils
        .VirtualScroller()
        .rowHeight(size)
        .enter(legendEnter)
        .update(legendUpdate)
        .exit(legendExit)
        .svg(vm._fullSvg)
        .totalRows(vm._config.legend.length)
        .viewport(d3.select('.empty-chart'))
        // The chart's own height below the legend title, less room for the
        // scroll hint, rather than whatever .empty-chart measures.
        .availableHeight(
          Math.max(21, vm._config.size.height - marginTop - lineNumber * 14 - 30)
        )
        .lineNumber(lineNumber);

      virtualScroller.data(vm._config.legend, function (d) {
        return d.name;
      });
      legendBox.call(virtualScroller);

      // End of checkbox case
    } else {
      var legend;
      if (vm._config.styles && vm._addStyle.legend.position === 'bottom') {
        legend = legendBox
          .selectAll('.legend')
          .data(vm._config.legend)
          .enter()
          .append('g')
          .attr('class', 'legend')
          .attr('width', vm._width / (vm._config.legend.length + 1))
          .attr('transform', function (d, i) {
            // Horizontal position
            // What if there are too many legends?
            return (
              'translate(' +
              (vm._width / (vm._config.legend.length + 1)) * i +
              ',' +
              (vm._config.legendTitle && lineNumber > 1
                ? lineNumber * lineHeight
                : 0) *
                19 +
              ')'
            );
          });
      } else {
        legend = legendBox
          .selectAll('.legend')
          .data(vm._config.legend)
          .enter()
          .append('g')
          .attr('class', 'legend')
          .attr('transform', function (d, i) {
            return (
              'translate(' +
              5 +
              ',' +
              (vm._config.legendTitle && lineNumber > 1
                ? lineNumber * lineHeight + i
                : 1 + i) *
                19 +
              ')'
            );
          });
      }

      if (vm._addStyle.legend.figure === 'circle') {
        legend
          .append('circle')
          .attr('cx', 2)
          .attr('cy', 9)
          .attr('r', 7)
          .attr('stroke-width', 2)
          .attr('stroke', function (d) {
            return vm._scales.color(d.name);
          })
          .attr('fill', function (d) {
            return vm._scales.color(d.name);
          })
          .attr('fill-opacity', 0.8);
      } else {
        legend
          .append('rect')
          .attr('x', 0)
          .attr('y', 4)
          .attr('width', 10)
          .attr('height', 10)
          .attr('rx', 2)
          .attr('fill', function (d) {
            return vm._scales.color(d.name);
          });
      }

      legend
        .append('text')
        .attr('x', 16)
        .attr('y', 9)
        .attr('dy', '.35em')
        .attr('text-anchor', 'start')
        .text(function (d) {
          // External function call. It must be after all the internal code; allowing the user to overide
          return d.name;
        });

      // Cut label text if text size exceeds 80% of container
      let lbWidth = vm._config.size.margin.right - 19;
      legend.selectAll('text').each(function (d) {
        if (typeof d.name === 'string') {
          if (this.getComputedTextLength() > lbWidth) {
            d3.select(this)
              .attr('title', d.name)
              .on('mouseover', legendTip.show)
              .on('mouseout', legendTip.hide);
            vm.helper.utils.fitWords(this, lbWidth);
          } else {
            return d;
          }
        }
      });
    }

    /**
     * Give some extra style
     */

    legendBox
      .selectAll('.legend text')
      .style('fill', vm._addStyle.legend.text.textColor)
      .attr('font-size', vm._addStyle.legend.text.fontSize)
      .attr('font-weight', vm._addStyle.legend.text.fontWeight);

    if (vm._config.legendType !== 'checkbox') {
      // Placed once the axes are drawn (Chart.draw): a key that moves under
      // the chart goes below the x axis as actually drawn.
      vm._plainLegendBox = legendBox;
    }

    // Prevent default scrolling of all elements inside legendBox
    let isFirefox = typeof InstallTrigger !== 'undefined';
    let support =
      'onwheel' in d3.select('.legendBox')
        ? 'wheel' // Modern browsers support 'wheel'
        : document.onmousewheel !== undefined
        ? 'mousewheel' // Webkit and IE support at least 'mousewheel'
        : 'DOMMouseScroll'; // let's assume that remaining browsers are older Firefox
    if (isFirefox) {
      // Newer Firefox versions support wheel events.
      // DOMMouseScroll is not supported yet.
      support = 'wheel';
    }
    d3.select('.legendBoxBackground').on(support, function () {
      var evt = d3.event;
      evt.preventDefault();
    });

    d3.select('.scroll-legend').on(support, function () {
      var evt = d3.event;
      evt.preventDefault();
    });

    legendBox.selectAll('text').on(support, function () {
      var evt = d3.event;
      evt.preventDefault();
    });

    legendBox.selectAll('rect').on(support, function () {
      var evt = d3.event;
      evt.preventDefault();
    });

    legendBox.selectAll('path').on(support, function () {
      var evt = d3.event;
      evt.preventDefault();
    });
  };

  /**
   * A key that doesn't fit the right margin (a phone, say) flows in rows
   * under the chart instead, full names restored, and the SVG grows to hold
   * it: the plot keeps its size.
   * @param {d3.Selection} legendBox
   */
  function legendBelowWhenNarrow(legendBox) {
    var vm = this; // eslint-disable-line no-invalid-this
    var items = legendBox.selectAll('.legend');
    if (items.empty()) return;
    var margin = vm._config.size.margin;
    var widest = 0;
    items.select('text').each(function () {
      var full = d3.select(this).attr('title');
      if (full) d3.select(this).text(full);
      widest = Math.max(widest, this.getComputedTextLength() + 16);
    });
    var title = legendBox.select('.legend-title');
    var titleWidth = title.empty() ? 0 : title.node().getBBox().width;
    if (widest + 10 <= margin.right && titleWidth <= margin.right) {
      return;
    }
    var avail = vm._config.size.width - margin.left - 8;
    var y = 0;
    if (!title.empty()) {
      title.text(vm._config.legendTitle).attr('x', 0).attr('y', 12);
      y = 22;
    }
    var x = 0;
    items.each(function () {
      var w = this.getBBox().width + 14;
      if (x > 0 && x + w > avail) {
        x = 0;
        y += 18;
      }
      d3.select(this).attr('transform', 'translate(' + x + ',' + y + ')');
      x += w;
    });
    var height = y + 20;
    // Under the x axis as drawn: staggered labels and its title included.
    var top = vm._config.size.height + 4;
    if (vm._xAxis && vm._xAxis.node()) {
      var axisBox = vm._xAxis.node().getBBox();
      var axisY = /translate\(\s*[-\d.e]+[ ,]+([-\d.e]+)/.exec(vm._xAxis.attr('transform') || '');
      var axisBottom = margin.top + (axisY ? +axisY[1] : vm._height) + axisBox.y + axisBox.height;
      top = Math.max(top, axisBottom + 10);
    }
    legendBox.attr('transform', 'translate(' + margin.left + ',' + top + ')');
    height += top - vm._config.size.height;
    var svgWidth = vm._fullSvg.attr('width');
    var svgHeight = vm._config.size.height + height + 8;
    vm._fullSvg
      .attr('height', svgHeight)
      .attr('viewBox', '0 0 ' + svgWidth + ' ' + svgHeight);
  }

  Chart.drawGrid = function () {
    var vm = this;
    return vm;
  };

  Chart.drawAxes = function () {
    var vm = this;
    var yAxis;

    /**
     * Draw axes depends on axes config and styles.
     * Let's start with config.
     */

    //Axes tooltip
    const axesTip = vm.helper.utils.d3.tip().attr('class', 'd3-tip title-tip').html((d) => {
      return '<div class="title-tip">' + d + '</div>';
    });

    if (
      (!vm._config.yAxis ||
        (vm._config.yAxis && vm._config.yAxis.enabled !== false)) &&
      (!vm._config.xAxis ||
        (vm._config.xAxis && vm._config.xAxis.enabled !== false))
    ) {
      vm._svg.call(axesTip);
    }

    /**
     * Config axes
     */

    // y

    if (
      !vm._config.yAxis ||
      (vm._config.yAxis && vm._config.yAxis.enabled !== false)
    ) {
      yAxis = vm._svg.append('g').attr('class', 'y axis').call(vm._axes.y);

      if (vm._config.yAxis && vm._config.yAxis.text) {
        yAxis
          .append('text')
          .attr('class', 'axis-title')
          .attr('y', -vm._margin.left * 0.7)
          .attr('x', -vm._height / 2)
          .attr('transform', 'rotate(-90)')
          .attr('text-anchor', 'middle')
          .text(vm._config.yAxis.text);
      }

      if (vm._config.yAxis && vm._config.yAxis.scaleText) {
        yAxis
          .append('text')
          .attr('class', 'axis-scale-title')
          .attr('y', -12)
          .attr('x', -12)
          .attr('font-weight', 'bold')
          .attr('text-anchor', 'middle')
          .text(vm._config.yAxis.scaleText);
      }
    }

    if (
      vm._config.yAxis.domain &&
      vm._config.yAxis.domain.hasOwnProperty('enabled')
    ) {
      if (vm._config.yAxis.ticks) {
        if (
          vm._config.yAxis.domain.enabled === false &&
          vm._config.yAxis.ticks.enabled === false
        ) {
          d3.select('g.y.axis .domain').remove();
          d3.selectAll('g.y.axis .tick').remove();
        } else if (
          vm._config.yAxis.domain.enabled === false &&
          vm._config.yAxis.ticks.enabled === true
        ) {
          d3.select('g.y.axis .domain').remove();
          // d3.selectAll('g.y.axis .tick text').remove();
        }
      } else {
        if (vm._config.yAxis.domain.enabled === false) {
          d3.select('g.y.axis .domain').remove();
          d3.selectAll('g.y.axis .tick').remove();
        }
      }
    }

    if (
      !vm._config.yAxis ||
      (vm._config.yAxis && vm._config.yAxis.enabled !== false)
    ) {
      // Add ellipsis to cut label text when too long
      // for yAxis on the left
      yAxis.selectAll('text').each(function (d) {
        let element = this;
        if (typeof d === 'string') {
          if (this.getComputedTextLength() > 0.8 * vm._margin.left) {
            d3.select(element)
              .on('mouseover', axesTip.show)
              .on('mouseout', axesTip.hide);
            vm.helper.utils.fitWords(this, 0.8 * vm._margin.left);
          } else {
            return d;
          }
        }
      });
    }

    // Dropdown Y axis
    if (
      vm._config.yAxis &&
      vm._config.yAxis.dropdown &&
      vm._config.yAxis.dropdown.enabled === true
    ) {
      var yAxisDropDown = d3
        .select(vm._config.bindTo)
        .append('div')
        .attr('class', 'dbox-yAxis-select')
        .append('select')
        .on('change', function () {
          vm.updateAxis('y', this.value);
        });

      /*
      .attr('style', function(){
                              var x = -1*d3.select(vm._config.bindTo).node().getBoundingClientRect().width/2+ vm._chart._margin.left/4;
                              var y = -1*d3.select(vm._config.bindTo).node().getBoundingClientRect().height/2;
                              return 'transform: translate('+x+'px,'+y+'px) rotate(-90deg);'
                            })
      */

      var x =
        (-1 *
          d3.select(vm._config.bindTo).node().getBoundingClientRect().width) /
          2 +
        vm._margin.left / 2.5;
      var y =
        (-1 *
          d3.select(vm._config.bindTo).node().getBoundingClientRect().height) /
        1.5;

      if (vm._config.yAxis.dropdown.styles) {
        var styles = vm._config.yAxis.dropdown.styles;
        styles.display = 'block';
        styles.transform = 'translate(' + x + 'px,' + y + 'px) rotate(-90deg)';
        styles.margin = 'auto';
        styles['text-align'] = 'center';
        styles['text-align-last'] = 'center';

        d3.select('.dbox-yAxis-select select').styles(styles);

        d3.select('.dbox-yAxis-select select option').styles({
          'text-align': 'left',
        });
      } else {
        d3.select('.dbox-yAxis-select select').styles({
          display: 'block',
          transform: 'translate(' + x + 'px,' + y + 'px) rotate(-90deg)',
          margin: 'auto',
          'text-align': 'center',
          'text-align-last': 'center',
        });

        d3.select('.dbox-yAxis-select select option').styles({
          'text-align': 'left',
        });
      }

      if (vm._config.yAxis.dropdown.options) {
        yAxisDropDown
          .selectAll('option')
          .data(vm._config.yAxis.dropdown.options)
          .enter()
          .append('option')
          .attr('class', function (d) {
            return d.value;
          })
          .attr('value', function (d) {
            return d.value;
          })
          .text(function (d) {
            return d.title;
          })
          .property('selected', function (d) {
            return d.selected;
          });
      } else {
        console.log('No options present in config');
      }
    }

    // y

    /////////////////////////////

    // x
    if (
      !vm._config.xAxis ||
      (vm._config.xAxis && vm._config.xAxis.enabled !== false)
    ) {
      vm._xAxis = vm._svg
        .append('g')
        .attr('class', 'x axis')
        .attr('transform', 'translate(0,' + vm._height + ')')
        .call(vm._axes.x);

      // Move axis domain line
      if (vm._config.yAxis.scale === 'linear' && vm._scales.y.domain()[0] < 0) {
        vm._xAxis
          .select('.domain')
          .attr(
            'transform',
            'translate(0,-' +
              Math.abs(vm._scales.y.range()[0] - vm._scales.y(0)) +
              ')'
          );
      }

      // Do not show line if axis is disabled
      if (vm._config.xAxis.line && vm._config.xAxis.line.enabled === false) {
        vm._xAxis.selectAll('path').style('display', 'none');
      }

      // Set custom position for ticks
      if (vm._config.xAxis.ticks && vm._config.xAxis.ticks.x) {
        vm._xAxis.selectAll('text').attr('dx', vm._config.xAxis.ticks.x);
      }

      if (vm._config.xAxis.ticks && vm._config.xAxis.ticks.y) {
        vm._xAxis.selectAll('text').attr('dy', vm._config.xAxis.ticks.y);
      }

      // Disable ticks when set to false
      if (
        vm._config.xAxis.ticks &&
        vm._config.xAxis.ticks.line &&
        vm._config.xAxis.ticks.line.enabled === false
      ) {
        vm._xAxis.selectAll('line').style('display', 'none');
      }
    }

    if (vm._config.xAxis && vm._config.xAxis.text) {
      vm._svg
        .select('.x.axis')
        .append('text')
        .attr('class', 'axis-title')
        .attr('x', vm._width / 2)
        .attr('y', 40)
        .style('text-anchor', 'middle')
        .text(vm._config.xAxis.text);
    }

    if (vm._config.xAxis && vm._config.xAxis.scaleText && vm._xAxis) {
      vm._xAxis
        .append('text')
        .attr('class', 'axis-scale-title')
        .attr('x', vm._width)
        .attr('y', 15)
        .style('text-anchor', 'start')
        .text(vm._config.xAxis.scaleText);
    }

    if (
      vm._config.xAxis.domain !== undefined &&
      vm._config.xAxis.domain.hasOwnProperty('enabled')
    ) {
      if (vm._config.xAxis.ticks) {
        if (
          vm._config.xAxis.domain.enabled === false &&
          vm._config.xAxis.ticks.enabled === false
        ) {
          d3.select(vm._config.bindTo + ' g.x.axis .domain').remove();
          d3.selectAll('g.x.axis .tick').remove();
        } else if (
          vm._config.xAxis.domain.enabled === false &&
          vm._config.xAxis.ticks.enabled === true
        ) {
          d3.select(vm._config.bindTo + ' g.x.axis .domain').remove();
          // d3.selectAll('g.x.axis .tick text').remove();
        }
      } else {
        if (vm._config.xAxis.domain.enabled === false) {
          d3.select(vm._config.bindTo + ' g.x.axis .domain').remove();
          d3.selectAll(vm._config.bindTo + ' g.x.axis .tick').remove();
        }
      }
    }

    // Dropdown X axis
    if (
      vm._config.xAxis &&
      vm._config.xAxis.dropdown &&
      vm._config.xAxis.dropdown.enabled === true
    ) {
      var xAxisDropDown = d3
        .select(vm._config.bindTo)
        .append('div')
        .attr('class', 'dbox-xAxis-select')
        .append('select')
        .on('change', function () {
          vm.updateAxis('x', this.value);
        });

      if (vm._config.xAxis.dropdown.styles) {
        var styles = vm._config.xAxis.dropdown.styles;
        styles.display = 'block';
        styles.margin = 'auto';
        styles['text-align'] = 'center';
        styles['text-align-last'] = 'center';

        d3.select('.dbox-xAxis-select select').styles(styles);

        d3.select('.dbox-xAxis-select select option').styles({
          'text-align': 'left',
        });
      } else {
        d3.select('.dbox-xAxis-select select').styles({
          display: 'block',
          margin: 'auto',
          'text-align': 'center',
          'text-align-last': 'center',
        });

        d3.select('.dbox-xAxis-select select option').styles({
          'text-align': 'left',
        });
      }

      if (vm._config.xAxis.dropdown.options) {
        xAxisDropDown
          .selectAll('option')
          .data(vm._config.xAxis.dropdown.options)
          .enter()
          .append('option')
          .attr('class', function (d) {
            return d.value;
          })
          .attr('value', function (d) {
            return d.value;
          })
          .text(function (d) {
            return d.title;
          })
          .property('selected', function (d) {
            return d.selected;
          });
      } else {
        console.log('No options present in config');
      }
    }

    /**
     * Put the y axis title just clear of the widest tick label, so it never
     * sits on the numbers. When the left margin has no room for it, the title
     * goes above the axis instead, reading left to right.
     * @param {d3.Selection} axis the y axis group
     */
    function placeYAxisTitle(axis) {
      var title = axis.select('.axis-title');
      if (!axis.node() || title.empty()) return;
      var widest =
        d3.max(
          axis.selectAll('.tick text').nodes().map(function (n) {
            return n.getComputedTextLength();
          })
        ) || 0;
      var offset = widest + (vm._addStyle.yAxis.axis.paddingTick || 0) + 6 + 10;
      var height = title.node().getBBox().height || 12;
      if (offset + height <= vm._margin.left) {
        title
          .attr('transform', 'rotate(-90)')
          .attr('x', -vm._height / 2)
          .attr('y', -offset)
          .attr('text-anchor', 'middle');
      } else if (vm._margin.top >= height + 10) {
        // Above the axis, clear of the top tick label.
        title
          .attr('transform', null)
          .attr('x', -(widest + (vm._addStyle.yAxis.axis.paddingTick || 0) + 6))
          .attr('y', -10)
          .attr('text-anchor', 'start');
      } else {
        // No room above either: on the top gridline, just inside the plot,
        // with a halo so the line doesn't strike it through.
        title
          .attr('transform', null)
          .attr('x', 6)
          .attr('y', 0)
          .attr('dy', '0.35em')
          .attr('text-anchor', 'start')
          .style('stroke', TOKENS.surface)
          .style('stroke-width', 4)
          .style('paint-order', 'stroke');
      }
    }

    /**
     * Let's style axes
     */
    // Style Y axis
    if (vm._config.yAxis.enabled !== false && vm._addStyle.yAxis.enabled) {
      // d3.axis sets font-family="sans-serif" on the group; the axis takes
      // the page's font instead.
      yAxis.attr('font-family', null);
      // Axis line
      yAxis
        .selectAll('.domain')
        .attr('stroke-linecap', 'round')
        .attr('stroke-width', vm._addStyle.yAxis.axis.strokeWidth)
        .style('stroke', vm._addStyle.yAxis.axis.strokeColor)
        .attr('opacity', vm._addStyle.yAxis.axis.strokeOpacity);

      //axis title
      yAxis
        .selectAll('.axis-title')
        .attr('font-size', vm._addStyle.yAxis.title.fontSize)
        .attr('font-weight', vm._addStyle.yAxis.title.fontWeight)
        .style('fill', vm._addStyle.yAxis.title.textColor)
        .attr('text-anchor', vm._addStyle.yAxis.title.textAnchor);

      // Tick lines
      yAxis
        .selectAll('.tick line')
        .attr('stroke-width', vm._addStyle.yAxis.ticks.strokeWidth)
        .style('stroke', vm._addStyle.yAxis.ticks.strokeColor)
        .attr('stroke-opacity', vm._addStyle.yAxis.ticks.opacity)
        .attr('shape-rendering', 'crispEdges')
        .attr('width', vm._addStyle.yAxis.ticks.tickWidth)
        // Condition gridline
        .attr('stroke-dasharray', vm._addStyle.yAxis.ticks.gridDashed)
        .attr(
          'transform',
          'translate(-' + vm._addStyle.yAxis.axis.paddingTick + ', 0)'
        );
      // Don't draw first tick when styled as grid
      if (vm._addStyle.yAxis.ticks.grid) {
        yAxis
          .selectAll('.tick:first-of-type line:first-of-type')
          .style('stroke', 'none');
      }

      // Tick text
      yAxis
        .selectAll('.tick text')
        .attr('font-size', vm._addStyle.yAxis.labels.fontSize)
        .attr('font-weight', vm._addStyle.yAxis.labels.fontWeight)
        .style('fill', vm._addStyle.yAxis.labels.textColor)
        .style('font-variant-numeric', 'tabular-nums')
        .attr('text-anchor', vm._addStyle.yAxis.labels.textAnchor)
        .attr(
          'transform',
          'translate(-' + vm._addStyle.yAxis.axis.paddingTick + ', 0)'
        );

      placeYAxisTitle(yAxis);
    }

    // Style X axis
    if (vm._config.xAxis.enabled !== false && vm._addStyle.xAxis.enabled) {
      vm._xAxis.attr('font-family', null);
      // Axis line
      vm._xAxis
        .selectAll('.domain')
        .attr('stroke-linecap', 'round')
        .attr('stroke-width', vm._addStyle.xAxis.axis.strokeWidth)
        .style('stroke', vm._addStyle.xAxis.axis.strokeColor)
        .attr('opacity', vm._addStyle.xAxis.axis.strokeOpacity)
        .attr('shape-rendering', 'crispEdges');

      // Tick lines
      vm._xAxis
        .selectAll('.tick line')
        .attr('stroke-width', vm._addStyle.xAxis.ticks.strokeWidth)
        .style('stroke', vm._addStyle.xAxis.ticks.strokeColor)
        .attr(
          'transform',
          'translate(0, ' + vm._addStyle.xAxis.axis.paddingTick + ')'
        );
      // Don't draw first tick when styled as grid
      if (vm._addStyle.xAxis.ticks.grid) {
        vm._xAxis
          .selectAll('.tick:first-of-type line:first-of-type')
          .style('stroke', 'none');
      }

      // Tick text
      vm._xAxis
        .selectAll('.tick text')
        .attr('font-size', vm._addStyle.xAxis.labels.fontSize)
        .attr('font-weight', vm._addStyle.xAxis.labels.fontWeight)
        .style('fill', vm._addStyle.xAxis.labels.textColor)
        .style('font-variant-numeric', 'tabular-nums')
        .attr('text-anchor', vm._addStyle.xAxis.labels.textAnchor)
        .attr(
          'transform',
          vm._addStyle.xAxis.labels.rotate
            ? 'translate(0,55) rotate(' +
                vm._addStyle.xAxis.axis.labels.rotate +
                ')'
            : 'translate(0, ' + vm._addStyle.xAxis.axis.paddingTick + ')'
        );
    }

    // Category labels that don't fit are thinned (every second, third, ...
    // label shown), never turned sideways or cut. Measured on this chart's
    // own axis: a page-wide '.x.axis' selector measured the first chart on
    // the page instead.
    var xTickTexts = vm._xAxis ? vm._xAxis.selectAll('.tick text') : d3.selectAll([]);
    var xStaggered = false;
    const biggestLabelWidth =
      d3.max(
        xTickTexts.nodes().map(function (o) {
          return o.getComputedTextLength();
        })
      ) || 0;
    if (
      vm._xAxis &&
      !vm._addStyle.xAxis.labels.rotate &&
      (!vm._config.xAxis ||
        (vm._config.xAxis && vm._config.xAxis.enabled !== false))
    ) {
      var tickNodes = vm._xAxis.selectAll('.tick').nodes();
      var tickX = function (node) {
        var m = /translate\(\s*([-\d.e]+)/.exec(node.getAttribute('transform') || '');
        return m ? +m[1] : 0;
      };
      var tickStep =
        tickNodes.length > 1
          ? Math.abs(tickX(tickNodes[1]) - tickX(tickNodes[0]))
          : Infinity;
      var xTicks = vm._xAxis.selectAll('.tick');
      if (
        biggestLabelWidth + 8 > tickStep &&
        vm._scales.x.bandwidth &&
        xTicks.size() <= 12 &&
        biggestLabelWidth + 8 <= 2 * tickStep
      ) {
        // A short list of categories: every one keeps its name, on two
        // alternating rows (thinning would leave bars unnamed).
        xStaggered = true;
        xTicks.each(function (d, i) {
          if (i % 2) d3.select(this).select('text').attr('dy', '1.91em');
        });
      } else if (biggestLabelWidth + 8 > tickStep) {
        var every = Math.ceil((biggestLabelWidth + 8) / tickStep);
        xTicks.each(function (d, i) {
          d3.select(this)
            .select('text')
            .style('display', i % every === 0 ? null : 'none');
        });
      }
    }

    if (vm._config.xAxis.enabled !== false && vm._addStyle.xAxis.enabled) {
      // Axis title
      vm._xAxis
        .selectAll('.axis-title')
        .attr('font-size', vm._addStyle.xAxis.title.fontSize)
        .attr('font-weight', vm._addStyle.xAxis.title.fontWeight)
        .style('fill', vm._addStyle.xAxis.title.textColor)
        .attr('text-anchor', vm._addStyle.xAxis.title.textAnchor)
        .attr(
          'transform',
          'translate(0, ' +
            ((vm._addStyle.xAxis.labels.rotate
              ? d3.min([vm._config.size.margin.bottom * 0.7, biggestLabelWidth])
              : vm._addStyle.xAxis.axis.paddingTick) +
              (xStaggered ? 14 : 0)) +
            ')'
        );
    }

    /**
     * Already replaced with addStyle
     */
    /*if (vm._config.yAxis && vm._config.yAxis.enabled !== false) {

      if (vm._config.yAxis && vm._config.yAxis.text) {
        yAxis.append('text')
          .attr('class', 'label title')
          .attr('transform', 'rotate(-90)')
          .attr('y', vm._config.yAxis.y ? vm._config.yAxis.y : -50)
          .attr('x', -150)
          .attr('dy', '.71em')
          .style('text-anchor', 'middle')
          .style('fill', vm._config.yAxis.fill ? vm._config.yAxis.fill : 'black')
          .style('font-size', vm._config.yAxis['font-size'] ? vm._config.yAxis['font-size'] : '12px')
          .style('font-weight', vm._config.xAxis['font-weight'] ? vm._config.xAxis['font-weight'] : '600')
          .text(vm._config.yAxis.text);
      }
    }*/

    // Set ticks straight or dashed, to be replaced with *addStyle -checked
    if (
      vm._config.yAxis.ticks &&
      vm._config.yAxis.ticks.enabled &&
      vm._config.yAxis.ticks.style
    ) {
      switch (vm._config.yAxis.ticks.style) {
        case 'straightLine':
          break;
        case 'dashLine':
          d3.selectAll('g.y.axis .tick line').attr('stroke-dasharray', '5, 5');
          break;
      }
    }
    // To be replaced with *addStyle -checked
    if (
      vm._config.yAxis.domain &&
      vm._config.yAxis.domain.enabled &&
      vm._config.yAxis.domain.stroke
    ) {
      d3.select('g.y.axis .domain').attr(
        'stroke',
        vm._config.yAxis.domain.stroke
      );
    }

    // To be replaced with *addStyle -checked
    if (
      vm._config.yAxis.domain &&
      vm._config.yAxis.domain.enabled &&
      vm._config.yAxis.domain['stroke-width']
    ) {
      d3.select('g.y.axis .domain').attr(
        'stroke-width',
        vm._config.yAxis.domain['stroke-width']
      );
    }

    // y

    /////////////////////////////

    // x

    if (
      !vm._config.xAxis ||
      (vm._config.xAxis && vm._config.xAxis.enabled !== false)
    ) {
      // To be replaced with *addStyle -checked
      if (vm._config.xAxis.ticks && vm._config.xAxis.ticks.style) {
        Object.keys(vm._config.xAxis.ticks.style).forEach(function (k) {
          vm._xAxis.selectAll('text').style(k, vm._config.xAxis.ticks.style[k]);
        });
      }

      // Set rotation for ticks, to be replaced with *addStyle -checked
      if (vm._config.xAxis.ticks && vm._config.xAxis.ticks.rotate) {
        vm._xAxis
          .selectAll('text')
          .attr('text-anchor', 'end')
          .attr('transform', 'rotate(' + vm._config.xAxis.ticks.rotate + ')');
      }

      // Set ticks straight or dashed, to be replaced with *addStyle -checked
      if (
        vm._config.xAxis.ticks &&
        vm._config.xAxis.ticks.enabled &&
        vm._config.xAxis.ticks.style
      ) {
        switch (vm._config.xAxis.ticks.style) {
          case 'straightLine':
            break;
          case 'dashLine':
            d3.selectAll(vm._config.bindTo + ' g.x.axis .tick line').attr(
              'stroke-dasharray',
              '5, 5'
            );
            break;
        }
      }
    }

    // To be replaced with *addStyle -checked
    if (
      vm._config.xAxis.domain &&
      vm._config.xAxis.domain.enabled &&
      vm._config.xAxis.domain.stroke
    ) {
      d3.select(vm._config.bindTo + ' g.x.axis .domain').attr(
        'stroke',
        vm._config.xAxis.domain.stroke
      );
    }

    // To be replaced with *addStyle -checked
    if (
      vm._config.xAxis.domain &&
      vm._config.xAxis.domain.enabled &&
      vm._config.xAxis.domain['stroke-width']
    ) {
      d3.select(vm._config.bindTo + ' g.x.axis .domain').attr(
        'stroke-width',
        vm._config.xAxis.domain['stroke-width']
      );
    }
  };

  Chart.updateAxis = function (axis, value) {
    var vm = this;

    if (axis === 'x') {
      vm._config.xAxis.dropdown.options.map((obj) => {
        if (obj.value === value) {
          obj.selected = true;
        } else {
          obj.selected = false;
        }
      });
    } else if (axis === 'y') {
      vm._config.yAxis.dropdown.options.map((obj) => {
        if (obj.value === value) {
          obj.selected = true;
        } else {
          obj.selected = false;
        }
      });
    }

    vm._config[axis] = value;

    var layer = vm.layers[0];

    layer._config = vm._config;

    vm.draw();

    // Trigger update chart axis
    if (vm._config.events && vm._config.events.change) {
      vm.dispatch.on('change.axis', vm._config.events.change(vm));
    }
  };

  Chart.dispatch = d3.dispatch('load', 'change');

  Chart.mapData = function (data, callback) {
    callback(null, data);
  };

  Chart.getDomains = function (data) {
    var vm = this;

    var domains = {};
    var minMax = [];
    var sorted = [];

    // Default ascending function
    var sortFunctionY = function (a, b) {
      return vm.utils.sortAscending(a.y, b.y);
    };
    var sortFunctionX = function (a, b) {
      return vm.utils.sortAscending(a.x, b.x);
    };

    // If applying sort
    if (vm._config.data.sort && vm._config.data.sort.order) {
      switch (vm._config.data.sort.order) {
        case 'asc':
          sortFunctionY = function (a, b) {
            return vm.utils.sortAscending(a.y, b.y);
          };
          sortFunctionX = function (a, b) {
            return vm.utils.sortAscending(a.x, b.x);
          };
          break;

        case 'desc':
          sortFunctionY = function (a, b) {
            return vm.utils.sortDescending(a.y, b.y);
          };
          sortFunctionX = function (a, b) {
            return vm.utils.sortDescending(a.x, b.x);
          };
          break;
      }
    }

    // xAxis
    if (vm._config.xAxis && vm._config.xAxis.scale) {
      switch (vm._config.xAxis.scale) {
        case 'linear':
          minMax = d3.extent(data, function (d) {
            return d.x;
          });
          domains.x = minMax;
          break;

        case 'time':
          minMax = d3.extent(data, function (d) {
            return d.x;
          });
          domains.x = minMax;
          break;

        case 'ordinal':
          // If the xAxis' order depends on the yAxis values
          if (vm._config.data.sort && vm._config.data.sort.axis === 'y') {
            sorted = data.sort(sortFunctionY);
          } else {
            sorted = data.sort(sortFunctionX);
          }

          domains.x = [];
          sorted.forEach(function (d) {
            domains.x.push(d.x);
          });

          break;

        case 'quantile':
          // The xAxis order depends on the yAxis values
          if (vm._config.data.sort && vm._config.data.sort.axis === 'y') {
            sorted = data.sort(sortFunctionY);
          } else {
            sorted = data.sort(sortFunctionX);
          }

          domains.q = [];
          sorted.forEach(function (d) {
            domains.q.push(d.x);
          });

          domains.x = d3.range(vm._config.xAxis.buckets);

          break;

        default:
          minMax = d3.extent(data, function (d) {
            return d.x;
          });
          domains.x = minMax;
          break;
      }
    } else {
      minMax = d3.extent(data, function (d) {
        return d.x;
      });
      domains.x = minMax;
    }

    // yAxis
    if (vm._config.yAxis && vm._config.yAxis.scale) {
      switch (vm._config.yAxis.scale) {
        case 'linear':
          minMax = d3.extent(data, function (d) {
            return d.y;
          });

          // Adjust for min values greater than zero
          // Set the min value to -10%
          if (minMax[0] > 0) {
            minMax[0] = minMax[0] - (minMax[1] - minMax[0]) * 0.1;
          }
          domains.y = minMax;
          break;

        case 'time':
          minMax = d3.extent(data, function (d) {
            return d.y;
          });
          domains.y = minMax;
          break;

        case 'ordinal':
          if (vm._config.data.sort && vm._config.data.sort.axis === 'y') {
            sorted = data.sort(function (a, b) {
              return vm.utils.sortAscending(a.y, b.y);
            });
            domains.y = [];
            sorted.forEach(function (d) {
              domains.y.push(d.x);
            });
          } else {
            domains.y = d3
              .map(data, function (d) {
                return d.y;
              })
              .keys()
              .sort(function (a, b) {
                return vm.utils.sortAscending(a, b);
              });
          }

          break;

        default:
          minMax = d3.extent(data, function (d) {
            return d.y;
          });
          domains.y = minMax;
          break;
      }
    } else {
      minMax = d3.extent(data, function (d) {
        return d.y;
      });
      domains.y = minMax;
    }

    return domains;
  };

  Chart.destroy = function () {
    var vm = this;
    d3.select(vm._config.bindTo).html('');
  };

  Chart.init(config);

  return Chart;
}
