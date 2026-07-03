declare module "@tmcw/togeojson" {
  // Loshangende typing — we lezen alleen geometry.type/coordinates.
  export function gpx(doc: Document): any;
  export function kml(doc: Document): any;
}
