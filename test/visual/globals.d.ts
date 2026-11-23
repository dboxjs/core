// What the gallery page puts on window, for the type check of cases.js.
declare var d3: any;

interface Window {
  dbox: typeof dbox;
  FIXTURES: any;
  GALLERY: any;
  __drawn: boolean;
  __afterDestroy: number;
  __errors: string[];
  __redraw: () => void;
  GALLERY_CASES: string[];
  API_CASES: Record<string, () => void>;
}
