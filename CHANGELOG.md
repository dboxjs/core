# 0.2.0 (unreleased)

An editorial default look (#75). A chart drawn with no addStyle takes the
page's typeface and colours, light or dark.

## @changes (visible to every host)
* Type and colour come from the page: text in currentColor at three levels,
  1 px axes, hairline grid, 400 weight except titles. Tokens: --dbox-text,
  --dbox-text-secondary, --dbox-text-muted, --dbox-axis, --dbox-grid,
  --dbox-surface, --dbox-tooltip-bg, --dbox-tooltip-text, --dbox-tooltip-border.
* Labels are fitted by whole words or thinned, never cut with "..." or turned
  sideways; up to 12 categories that don't fit show on two rows.
* Timeline: 2 px lines, markers on hover only, labels('none'|'last'|'all').
* Heatmap: square cells, no gaps, colorScale('sequential'|'diverging'|
  'quantile', {midpoint}); labels(true) centred with per-cell ink.
* Bars: two thirds of the slot, 56 px at most (maxThickness, barFill);
  values placed at their own end, inside the bar when they'd leave the plot.
* Spineplot: shares as % on the value axis and in the segments.
* Leaflet map: page font, https tiles (map.tiles, or false), labels() opt-in,
  rounded class breaks; map.max replaces the 'Porcentaje' title check.
* Legends: a plain key by default; none for a single series; a key that
  doesn't fit the right margin goes under the chart; checkboxes only when
  asked for (legendType('checkbox')), now sized from the chart.
* Tooltips: a default card in the page's font (overridable .d3-tip rule).
* With a y axis title and a top margin under 26 px, the top margin is 26.
* The Spanish scroll hint is gone: legendScrollHint(text).

## @fixes
* A timeline series with no values no longer stops the chart.
* A checkbox legend sized itself from the first .empty-chart on the page.
* dbox 0.1.9 could freeze the page cutting a legend label into a margin
  narrower than "...".

## @tests
* Playwright browser tests replace PhantomJS: npm test.

# 0.0.9

## @upgrades
* Implemented Delegation Design instead of Object Oriented Design
* helper.js - delegated general chart/layer data/functions with OLOO (Object linked to another object) 
* use of *.hasOwnProperty()* to verify properties

## @deprecated 
* Chart.prototype.generateScale()
