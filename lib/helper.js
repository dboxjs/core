import * as d3 from 'd3';
var d3Tip = require('d3-tip');
import * as _ from 'lodash';

export default function () {
  var vm = this; // Hard binded to chart

  var Helper = {
    chart: {
      config: vm._config,
      width: vm._width,
      height: vm._height,
      // A getter: addStyle() replaces vm._addStyle after the helper is made,
      // and the layers must see the style the host actually set.
      get style() {
        return vm._addStyle;
      },
      fullSvg: function () {
        return vm._fullSvg;
      },
      svg: function () {
        return vm._svg;
      }
    },
    utils: {
      d3: {}
    }
  };
  Helper.utils.d3.tip = typeof d3Tip === 'function' ? d3Tip : d3Tip.default;

  /**
   * Generate scale based on data and config
   * @param {*} data
   * @param {*} config
   * @returns
   */
  Helper.utils.generateScale = function (data, config) {
    var scale = {};
    var domains;
    if (!config.range) {
      throw 'Range is not defined';
    }
    // Used in bars.js when we want to create a groupBy or stackBy bar chart
    if (config.groupBy && config.groupBy === 'parent') {
      // Axis of type band
      domains = data.map(function (d) {
        return d[config.column];
      });
    } else if (config.stackBy && config.stackBy === 'parent') {
      domains = data[0].map(function (d) {
        return d.data[config.column];
      });
    } else if (config.groupBy === 'children') {
      // GroupBy Columns
      domains = config.column;
    } else if (config.groupBy === 'data') {
      // Considering the highest value on all the columns for each groupBy column
      domains = [
        0,
        d3.max(data, function (d) {
          return d3.max(config.column, function (column) {
            return d[column];
          });
        })
      ];
    } else if (config.stackBy === 'data') {
      // Using a d3.stack()
      domains = [
        0,
        d3.max(data, function (serie) {
          return d3.max(serie, function (d) {
            return d[1];
          });
        })
      ];
    } else if (config.groupBy === undefined && config.type === 'band') {
      // In case the axis is of type band and there is no groupby
      domains = data.map(function (d) {
        return d[config.column];
      });
    } else if (config.type === 'linear') {
      // Axis of type numeric
      if (config.minZero) {
        domains = [
          0,
          d3.max(data, function (d) {
            return +d[config.column];
          })
        ];
      } else {
        domains = d3.extent(data, function (d) {
          return +d[config.column];
        });
      }
    } else {
      // Axis of type band
      domains = data.map(function (d) {
        return d[config.column];
      });
    }

    if (config.domains && Array.isArray(config.domains)) {
      domains = config.domains;
    } else if (
      Array.isArray(config.include) &&
      (config.type === 'linear' || !config.type) &&
      domains.length === 2
    ) {
      // Values the axis must reach besides the data: a host's annotations,
      // say, so a note stays where its author put it.
      var extra = config.include.map(Number).filter(function (v) {
        return isFinite(v);
      });
      if (extra.length) {
        domains = [d3.min([domains[0]].concat(extra)), d3.max([domains[1]].concat(extra))];
      }
    }

    if (config.type) {
      switch (config.type) {
        case 'linear':
          scale = d3
            .scaleLinear()
            .rangeRound(config.range)
            .domain(domains)
            .nice();
          break;

        case 'time':
          scale = d3.scaleTime().range(config.range);
          // .domain(domains);
          break;

        case 'ordinal':
          scale = d3
            .scaleBand()
            .rangeRound(config.range)
            .padding(0.1)
            .domain(domains);
          break;

        case 'band':
          scale = d3
            .scaleBand()
            .rangeRound(config.range)
            .domain(domains)
            .padding(0.1);
          break;

        case 'quantile':
          scale = d3
            .scaleBand()
            .rangeRound(config.range)
            .padding(0.1)
            .domain(
              data.map(function (d) {
                return d[config.column];
              })
            );
          if (!config.bins) {
            config.bins = 10;
          }
          scale = d3.scaleQuantile().range(d3.range(config.bins));
          break;

        default:
          scale = d3
            .scaleLinear()
            .rangeRound(config.range)
            .domain(domains)
            .nice();
          break;
      }
    } else {
      scale = d3
        .scaleLinear()
        .rangeRound(config.range)
        .domain(domains)
        .nice();
    }

    // A bar fills `bandFill` of its slot and is at most `maxBandwidth` thick:
    // the band keeps its step (so the category sits where it did) and the
    // rest becomes padding. Not for a groupBy parent band, whose width the
    // grouped bars share.
    if (
      (config.maxBandwidth || config.bandFill) &&
      config.groupBy !== 'parent' &&
      (config.type === 'band' || config.type === 'ordinal') &&
      scale.bandwidth &&
      scale.domain().length
    ) {
      var n = scale.domain().length;
      var span = Math.abs(config.range[1] - config.range[0]);
      var p = config.bandFill ? 1 - config.bandFill : scale.paddingInner();
      if (config.maxBandwidth && (span / n) * (1 - p) > config.maxBandwidth) {
        p = 1 - (config.maxBandwidth * n) / span;
      }
      p = Math.max(0.1, Math.min(0.95, p));
      scale.paddingInner(p).paddingOuter(p / 2);
    }

    return scale;
  };

  /**
   * Format numbers
   * @param {Object} config - configurate current formatter
   * @param {number} config.decimals - Quantity of decimals to use
   * @param {string} config.axis - Current scale selected from axis ['xAxis', 'yAxis']
   * @param {string} config.formatPreffix - Preffix to use in formatting. Eg. '$'
   * @param {string} config.formatSuffix - Suffix to use in formatting. Eg. '%'
   * @param {boolean} [smallNumber] - Display number in small format
   * @returns Function configured to parse a number [d]
   */
  Helper.utils.format = function (config, smallNumber) {
    if (!config) {
      // Default config
      var linearAxis =
        vm._config.yAxis && vm._config.yAxis.scale === 'linear' ?
        'yAxis' :
        vm._config.xAxis && vm._config.xAxis.scale === 'linear' ?
        'xAxis' :
        '';
      config = {
        decimals: vm._config.decimals,
        axis: linearAxis,
        formatPreffix: vm._config.formatPreffix,
        formatSuffix: vm._config.formatSuffix
      };
    }
    return function (d) {
      if (Number.isNaN(Number(d))) {
        // d is not a number, return original value
        return d;
      }
      var fullNumber = smallNumber ? false : true;
      var floatingPoints = 1; // Default
      if (config.decimals !== undefined && Number.isInteger(config.decimals)) {
        floatingPoints = Number(config.decimals);
      }
      var value = '';
      if (config.formatPreffix) {
        value += config.formatPreffix;
      }
      var suffix = '';

      if (smallNumber) {
        var currentAxis = config.axis;
        var mean = currentAxis ?
          d3.mean(vm._scales[currentAxis.replace('Axis', '')].ticks()) :
          d;

        if (mean >= 1000000000000) {
          if (currentAxis) {
            vm._config[currentAxis].scaleText = 'Billones';
          } else {
            suffix = ' billones';
          }
          d = d / 1000000000000;
        } else if (mean >= 1000000000) {
          // Thousands of millions
          if (currentAxis) {
            vm._config[currentAxis].scaleText = 'Miles de millones';
          } else {
            suffix = ' mil millones';
          }
          d = d / 1000000000;
        } else if (mean >= 1000000) {
          // Millions
          if (currentAxis) {
            vm._config[currentAxis].scaleText = 'Millones';
          } else {
            suffix = ' millones';
          }
          d = d / 1000000;
        } else if (mean >= 10000) {
          // Thousands
          if (currentAxis) {
            vm._config[currentAxis].scaleText = 'Miles';
          } else {
            suffix = ' mil';
          }
          d = d / 1000;
        }
      }

      if (Number.isInteger(d)) {
        value += d3.format(',.0f')(d);
      } else if (d > 1) {
        value += d3.format(',.' + floatingPoints + 'f')(d);
      } else {
        var floats = d.toString().split('.')[1];
        var points = 1;
        if (floats) {
          for (let index = 0; index < floats.length; index++) {
            const number = Number(floats[index]);
            if (number === 0) {
              points += 1;
            } else {
              break;
            }
          }
          value += d3.format(',.' + points + 'f')(d);
        }
      }
      value += suffix;

      if (config.formatSuffix && value.indexOf(config.formatSuffix) < 0) {
        value += config.formatSuffix;
      }
      return value;
    };
  };

  /**
   * Shorten a text node to fit `width` by dropping whole words from the end
   * and adding an ellipsis. A single word that is still too wide is kept
   * whole: a word is never cut. Returns true when the text was shortened.
   */
  /**
   * Ink for text drawn on a filled mark: white or near-black, whichever
   * contrasts more with the fill (WCAG relative luminance).
   * @param {string} fill a colour d3.color understands
   * @returns {string}
   */
  Helper.utils.inkOn = function (fill) {
    var c = d3.color(fill);
    if (!c) return '#1a1a19';
    c = c.rgb();
    var lum = function (v) {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    var l = 0.2126 * lum(c.r) + 0.7152 * lum(c.g) + 0.0722 * lum(c.b);
    var onWhite = 1.05 / (l + 0.05);
    var onDark = (l + 0.05) / (0.0109 + 0.05);
    return onWhite >= onDark ? '#ffffff' : '#1a1a19';
  };

  /**
   * The page's surface colour, for halos, rings and hairlines between marks.
   * A host may set --dbox-surface; when it hasn't, dbox reads the first
   * opaque background behind the chart and sets the variable on `target`
   * (dbox's own SVG, or the map container). It is worked out again on every
   * draw: a value dbox set earlier is cleared first, so a page that switches
   * theme, or a host that adds the token later, is picked up.
   * @param {Element} container where the chart sits
   * @param {Element} [target] where to set the variable (default: container)
   */
  Helper.utils.ensureSurface = function (container, target) {
    target = target || container;
    if (!container || !target || !target.style || typeof getComputedStyle !== 'function') return;
    if (target.getAttribute('data-dbox-surface') === 'auto') {
      target.style.removeProperty('--dbox-surface');
      target.removeAttribute('data-dbox-surface');
    }
    if (getComputedStyle(target).getPropertyValue('--dbox-surface').trim()) return;
    var bg = null;
    for (var n = container; n && n.nodeType === 1; n = n.parentElement) {
      // Leaflet's stylesheet paints its container #ddd: that isn't the page.
      if (n.classList && n.classList.contains('leaflet-container')) continue;
      var c = d3.color(getComputedStyle(n).backgroundColor);
      if (c && c.opacity > 0.99) {
        bg = c.toString();
        break;
      }
    }
    target.style.setProperty('--dbox-surface', bg || 'Canvas');
    target.setAttribute('data-dbox-surface', 'auto');
  };

  Helper.utils.fitWords = function (node, width) {
    var full = node.textContent;
    if (node.getComputedTextLength() <= width) return false;
    var words = full.split(/\s+/);
    while (words.length > 1) {
      words.pop();
      node.textContent = words.join(' ') + '\u2026';
      if (node.getComputedTextLength() <= width) break;
    }
    if (words.length === 1) node.textContent = words[0] + (full.indexOf(' ') > -1 ? '\u2026' : '');
    d3.select(node).attr('title', full);
    return true;
  };

  // wrap function used in x axis labels: breaks on spaces into lines no
  // wider than `width`; a last line that still doesn't fit drops whole words.
  Helper.utils.wrap = function (text, width, tooltip) {
    text.each(function () {
      var text = d3.select(this),
        words = text
        .text()
        .split(/\s+/)
        .reverse(),
        word,
        line = [],
        lineNumber = 0,
        lineHeight = 1.1, // ems
        y = text.attr('y'),
        // Lines start where the text does (axis ticks have no x: 0).
        x = text.attr('x') || 0,
        dy = parseFloat(text.attr('dy')) || 0,
        tspan = text
        .text(null)
        .append('tspan')
        .attr('x', x)
        .attr('y', y)
        .attr('dy', dy + 'em');

      while ((word = words.pop())) {
        line.push(word);
        tspan.text(line.join(' '));
        if (tspan.node().getComputedTextLength() > width && line.length > 1) {
          line.pop();
          tspan.text(line.join(' '));
          if (lineNumber >= 1) {
            // Two lines at most: the rest of the words go into the second.
            tspan.text(line.concat([word], words.reverse()).join(' '));
            if (Helper.utils.fitWords(tspan.node(), width) && tooltip) {
              text.on('mouseover', tooltip.show).on('mouseout', tooltip.hide);
            }
            words = [];
            break;
          }
          line = [word];
          tspan = text
            .append('tspan')
            .attr('x', x)
            .attr('y', y)
            .attr('dy', ++lineNumber * lineHeight + dy + 'em')
            .text(word);
        }
      }
    });
  };

  Helper.utils.sortAscending = function (a, b) {
    if (!Number.isNaN(+a) && !Number.isNaN(+b)) {
      // If both values are numbers use numeric value
      return Number(a) - Number(b);
    } else if (!Number.isNaN(+a) && Number.isNaN(+b)) {
      return -1;
    } else if (Number.isNaN(+a) && !Number.isNaN(+b)) {
      return 1;
    } else if (a <= b) {
      return -1;
    } else {
      return 1;
    }
  };

  Helper.utils.sortDescending = function (a, b) {
    if (!Number.isNaN(+b) && !Number.isNaN(+a)) {
      // If both values are numbers use numeric value
      return Number(b) - Number(a);
    } else if (!Number.isNaN(+b) && Number.isNaN(+a)) {
      return -1;
    } else if (Number.isNaN(+b) && !Number.isNaN(+a)) {
      return 1;
    } else if (b <= a) {
      return -1;
    } else {
      return 1;
    }
  };

  Helper.utils.VirtualScroller = function () {
    var enter = null,
      update = null,
      exit = null,
      data = [],
      dataid = null,
      svg = null,
      viewport = null,
      totalRows = 0,
      position = 0,
      rowHeight = 30,
      totalHeight = 0,
      viewportHeight = 0,
      visibleRows = 0,
      delta = 0,
      lineNumber = 0,
      lineHeight = 0.7, //ems
      scrollTop = 0,
      // The height the rows may take, from the chart's own size. Without it
      // the scroller measures the first .empty-chart on the page, which may
      // be another element, or this one before the host has laid it out.
      availableHeight = null;

    function virtualscroller(container) {
      function render(resize) {
        if (resize) {
          if (availableHeight !== null) {
            // Rows are drawn 21 px apart (see the transforms below).
            visibleRows = Math.max(1, Math.floor(availableHeight / 21));
          } else {
            /*
             * Tested values:
             * 240 -> 9 rows
             * 170 -> 13 rows
             */
            viewportHeight = parseInt(viewport.style('height')) - 170;
            visibleRows = Math.ceil(viewportHeight / rowHeight);
          }
        }
        var lastPosition = position;
        if (position < data.length && position >= 0 && scrollTop < 0) {
          position += 1;
        } else if (position <= data.length && position > 0 && scrollTop > 0) {
          position -= 1;
        }
        delta = position - lastPosition;
        scrollRenderFrame(position);
      }

      function scrollRenderFrame(scrollPosition) {
        var position0 = Math.max(
            0,
            Math.min(scrollPosition, totalRows - visibleRows + 1)
          ),
          position1 = position0 + visibleRows;
        container.each(function () {
          var rowSelection = container
            .selectAll('.legend-checkbox')
            .data(
              data.slice(position0, Math.min(position1, totalRows)),
              dataid
            );
          rowSelection
            .exit()
            .call(exit)
            .remove();
          rowSelection
            .enter()
            .append('g')
            .attr('class', 'legend-checkbox legend')
            .attr('random', function (d) {
              return d;
            })
            .call(enter)
            .attr('transform', function (d, i) {
              return (
                'translate(0,' +
                (vm._config.legendTitle && lineNumber > 1 ?
                  lineNumber * lineHeight + i :
                  1 + i) *
                21 +
                ')'
              );
            })
            .on('click', function (d) {
              // Run the custom function
              var i = data.findIndex(x => x.name === d.name);
              if (typeof vm._config.events.onClickLegend === 'function') {
                vm._config.events.onClickLegend.call(this, d, i);
              }
              d3.event.stopPropagation();
            });

          rowSelection.order();
          var rowUpdateSelection = container.selectAll('.legend-checkbox');

          rowUpdateSelection.call(update);

          rowUpdateSelection.each(function (d, i) {
            d3.select(this)
              .attr('font-weight', 'bold')
              .attr('transform', function (d) {
                return (
                  'translate(0,' +
                  (vm._config.legendTitle && lineNumber > 1 ?
                    lineNumber * lineHeight + i :
                    1 + i) *
                  21 +
                  ')'
                );
              });
          });
        });
      }

      virtualscroller.render = render;
      let isFirefox = typeof InstallTrigger !== 'undefined';
      let support =
        'onwheel' in d3.select('.legendBox') ?
        'wheel' // Modern browsers support "wheel"
        :
        document.onmousewheel !== undefined ?
        'mousewheel' // Webkit and IE support at least "mousewheel"
        :
        'wheel'; // let's assume that remaining browsers are older Firefox
      d3.select('.legendBox').on(support, function () {
        // isFirefox ? 'wheel' : 'mousewheel.zoom'
        //Chrome & IE: mousewheel.zoom | Firefox: DOMMouseScroll (not supported yet).
        var evt = d3.event;
        evt.preventDefault();
        scrollTop = isFirefox ? evt.deltaY : evt.wheelDelta;
        render(true);
      });
      render(true);
      drawScrollLegend(visibleRows);
    }

    function drawScrollLegend(visibleRows) {
      var scrollLegend = d3
        .select('.legendBox')
        .append('g')
        .attr('class', 'scroll-legend')
        .append('text')
        .attr('transform', `translate(0,${visibleRows * 25})`);

      // The hint is the host's text, in the page's language; none by default.
      var hint = vm._config.legendScrollHint;
      if (hint) {
        scrollLegend
          .append('tspan')
          .attr('x', 0)
          .attr('y', -4)
          .style('fill', 'var(--dbox-text-muted, currentColor)')
          .text(hint);
      }

      if (totalRows < visibleRows) {
        d3.selectAll('.scroll-legend').style('display', 'none');
      } else {
        d3.selectAll('.scroll-legend').style('display', 'flex');
      }
    }

    virtualscroller.render = function (resize) {};

    virtualscroller.data = function (_, __) {
      if (!arguments.length) return data;
      data = _;
      dataid = __;
      return virtualscroller;
    };

    virtualscroller.dataid = function (_) {
      if (!arguments.length) return dataid;
      dataid = _;
      return virtualscroller;
    };

    virtualscroller.enter = function (_) {
      if (!arguments.length) return enter;
      enter = _;
      return virtualscroller;
    };

    virtualscroller.update = function (_) {
      if (!arguments.length) return update;
      update = _;
      return virtualscroller;
    };

    virtualscroller.exit = function (_) {
      if (!arguments.length) return exit;
      exit = _;
      return virtualscroller;
    };

    virtualscroller.totalRows = function (_) {
      if (!arguments.length) return totalRows;
      totalRows = _;
      return virtualscroller;
    };

    virtualscroller.rowHeight = function (_) {
      if (!arguments.length) return rowHeight;
      rowHeight = +_;
      return virtualscroller;
    };

    virtualscroller.totalHeight = function (_) {
      if (!arguments.length) return totalHeight;
      totalHeight = +_;
      return virtualscroller;
    };

    virtualscroller.position = function (_) {
      if (!arguments.length) return position;
      position = +_;
      if (viewport) {
        viewport.node().scrollTop = position;
      }
      return virtualscroller;
    };

    virtualscroller.svg = function (_) {
      if (!arguments.length) return svg;
      svg = _;
      return virtualscroller;
    };

    virtualscroller.availableHeight = function (_) {
      if (!arguments.length) return availableHeight;
      availableHeight = _ === null ? null : +_;
      return virtualscroller;
    };

    virtualscroller.viewport = function (_) {
      if (!arguments.length) return viewport;
      viewport = _;
      return virtualscroller;
    };

    virtualscroller.delta = function () {
      return delta;
    };

    virtualscroller.legendTitle = function (_) {
      return legendTitle;
    };

    virtualscroller.lineNumber = function (_) {
      if (!arguments.length) return lineNumber;
      lineNumber = _;
      return virtualscroller;
    };

    const rebind = function (target, source) {
      var i = 1,
        n = arguments.length,
        method;
      while (++i < n)
        target[(method = arguments[i])] = d3_rebind(
          target,
          source,
          source[method]
        );
      return target;
    };

    // Method is assumed to be a standard D3 getter-setter:
    // If passed with no arguments, gets the value.
    // If passed with arguments, sets the value and returns the target.
    function d3_rebind(target, source, method) {
      return function () {
        var value = method.apply(source, arguments);
        return value === source ? target : value;
      };
    }

    return virtualscroller;
  };

  return Helper;
}
