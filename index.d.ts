// Types for dbox 0.2. The UMD bundle puts everything on the dbox global.
export as namespace dbox;

export type Row = Record<string, any>;

/** The space around the plot, in px. */
export interface Margin {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** The chart's outer size in px, with the margins inside it. */
export interface Size {
  width: number;
  height: number;
  margin: Margin;
}

/** One axis: whether it shows, what kind of scale it uses and its title. */
export interface AxisConfig {
  /** Draw the axis. */
  enabled: boolean;
  /** The scale: 'band' for categories, 'linear' for numbers, 'time' for dates. */
  scale?: 'band' | 'linear' | 'time';
  /** The axis title. */
  text?: string;
  /** Start a linear axis at zero. */
  minZero?: boolean;
}

/** Where a choropleth gets its shapes, and how to read them. */
export interface TopojsonConfig {
  /** Where to load the TopoJSON file from. */
  url: string;
  /** The map centre as [latitude, longitude]. */
  center: [number, number];
  /** The names of the objects to draw from the file. */
  objects: string[];
  /** The starting zoom level. */
  zoom: number;
  /** The lowest zoom level the user can reach. */
  minZoom?: number;
  /** The highest zoom level the user can reach. */
  maxZoom?: number;
  /** Reads the value a feature is matched on. */
  parser: (feature: any) => string | number;
  /** Reads a feature's id. */
  id: (feature: any) => string;
}

/** The map behind a leaflet layer. */
export interface MapConfig {
  /** The shapes to draw. */
  topojson: TopojsonConfig;
  /** Formats the numbers in the colour legend. */
  formatLegend?: (value: number) => string;
}

/** What chart() takes. */
export interface ChartConfig {
  /** The chart's size and margins. */
  size: Size;
  /** The x axis. */
  xAxis?: AxisConfig;
  /** The y axis. */
  yAxis?: AxisConfig;
  /** Show the legend. */
  legendEnabled?: boolean;
  /** The legend's title. A checkbox legend draws no rows without it. */
  legendTitle?: string;
  /**
   * Where to draw. For the bar, line, heatmap, scatter and spineplot layers, a selector
   * of the element, such as '#chart'. A map (the leaflet layer) takes the element's bare id,
   * such as 'leaflet-wrapper', with no '#'.
   */
  bindTo?: string;
  /** The map, for a leaflet layer. */
  map?: MapConfig;
  /** Callbacks, such as load, called once the chart has drawn. */
  events?: { load?: (chart: Chart) => void };
}

/** Data as rows. */
export interface RawData {
  /** One object per row. */
  raw: Row[];
}

/** Data loaded from a CSV file, one row per line, columns named in the header. */
export interface CsvData {
  /** The URL of the CSV file. */
  csv: string;
}

/** What data() takes. */
export type ChartData = RawData | CsvData;

/** One entry of the legend a host passes in. */
export interface LegendItem {
  /** The series name. */
  name: string;
  /** Whether the item's box is ticked. It does not hide the series. */
  active: boolean;
}

/** A colour scale: a function from a key to a colour. */
export interface ColorScale {
  (key: string): string;
  /** The keys it covers. */
  domain(): string[];
  /** The colours it gives out. */
  range(): string[];
}

/** An array of colours, or a scale. */
export type Colors = string[] | ColorScale;

/** What a layer module such as dbox.bars is; it is only ever passed to chart.layer(). */
export interface LayerFactory<L> {
  readonly __layer?: L;
}

/** What every layer has: end() goes back to the chart. */
export interface Layer {
  /** Finish this layer and go back to the chart. */
  end(): Chart;
}

/** A chart. */
export interface Chart {
  /**
   * Set where to draw. For the bar, line, heatmap, scatter and spineplot layers, a selector
   * of the element, such as '#chart'. A map (the leaflet layer) takes the element's bare id,
   * such as 'leaflet-wrapper', with no '#'.
   */
  bindTo(selector: string): Chart;
  /** Set the data to draw. */
  data(data: ChartData): Chart;
  /** Set the legend items a host controls. */
  legend(items: LegendItem[]): Chart;
  /**
   * Draw the legend as checkboxes. Drawing only: a click calls events.onClickLegend,
   * which is not in these types; keep an `events` object in the config.
   * Set legendTitle, or no rows draw.
   */
  legendType(type: 'checkbox'): Chart;
  /** Add a layer, such as dbox.bars, and get it back to configure. */
  layer<L>(factory: LayerFactory<L>): L & Layer;
  /** Draw the chart. */
  draw(): Chart;
  /** Empty the element the chart draws into. */
  destroy(): void;
}

/** A bar chart layer. */
export interface Bars extends Layer {
  /** The column on the x axis. */
  x(column: string): this;
  /** The column on the y axis. */
  y(column: string): this;
  /** The column the bar colours follow. */
  fill(column: string): this;
  /** An array of colours, or a d3 ordinal scale with its domain set. */
  colors(colors: Colors): this;
  /** Stack bars made of these columns. */
  stackBy(columns: string[]): this;
  /** Draw a bar for each of these columns, side by side per group. */
  groupBy(columns: string[]): this;
}

/** A line chart layer. */
export interface Timeline extends Layer {
  /**
   * The column on the x axis. It must hold text in the form YYYY-MM-DD or a
   * Date. A year such as "2020" or 2020 draws no line and raises no error:
   * write it as "2020-01-01".
   */
  x(column: string): this;
  /** The columns drawn as lines. */
  series(names: string[]): this;
  /** The colours, in order. */
  colors(colors: string[]): this;
  /** Value labels: 'last' (one at the end of each line) or 'all'. */
  labels(mode: 'last' | 'all'): this;
}

/** A heatmap layer. */
export interface Heatmap extends Layer {
  /** The column on the x axis. */
  x(column: string): this;
  /** The column on the y axis. */
  y(column: string): this;
  /** The column the cell colours follow. */
  fill(column: string): this;
  /** The colours, from the lowest value to the highest. */
  colors(colors: string[]): this;
  /** The title of the colour legend. */
  colorLegend(title: string): this;
  /** Sort the x and y categories. */
  sortBy(order: { x?: 'asc' | 'desc'; y?: 'asc' | 'desc' }): this;
  /** How values map to colours: 'diverging' is centred on options.midpoint. */
  colorScale(type: 'diverging', options: { midpoint: number }): this;
  /** Print each cell's value inside it. */
  labels(on: boolean): this;
}

/** A scatter plot layer. */
export interface Scatter extends Layer {
  /** The column on the x axis. */
  x(column: string): this;
  /** The column on the y axis. */
  y(column: string): this;
  /** The column the dot colours follow. */
  fill(column: string): this;
  /**
   * Called with no argument the dots stay circles. The implementation also
   * takes 'square' (squares); that form is not declared here.
   */
  figure(): this;
  /** The colours, in order. */
  colors(colors: string[]): this;
}

/** A spineplot layer: columns as wide as their category's total. */
export interface Spineplot extends Layer {
  /** Stack the segments of these columns. */
  stackBy(columns: string[]): this;
  /** The column the segment colours follow. */
  fill(column: string): this;
  /** The column that sets the width of each category. */
  value(column: string): this;
  /** The column of categories. */
  category(column: string): this;
  /** The colours, in order. */
  colors(colors: string[]): this;
}

/** A choropleth layer on a Leaflet map. */
export interface Leaflet extends Layer {
  /** The column that matches a row to a shape. */
  id(column: string): this;
  /** The column the shape colours follow. */
  fill(column: string): this;
  /** The opacity of the shapes, 0 to 1. */
  opacity(value: number): this;
  /** The colours, from the lowest value to the highest. */
  colors(colors: string[]): this;
  /** The title of the colour legend. */
  colorLegend(title: string): this;
}

/** Create a chart. */
export function chart(config: ChartConfig): Chart;

/** The bar chart layer, for chart.layer(). */
export const bars: LayerFactory<Bars>;
/** The line chart layer, for chart.layer(). */
export const timeline: LayerFactory<Timeline>;
/** The heatmap layer, for chart.layer(). */
export const heatmap: LayerFactory<Heatmap>;
/** The scatter plot layer, for chart.layer(). */
export const scatter: LayerFactory<Scatter>;
/** The spineplot layer, for chart.layer(). */
export const spineplot: LayerFactory<Spineplot>;
/** The choropleth layer, for chart.layer(). */
export const leaflet: LayerFactory<Leaflet>;
