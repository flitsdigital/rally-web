// GPX/KML — export (met de hand, exact het app-formaat) + import (togeojson).
import { gpx, kml } from "@tmcw/togeojson";
import type { StoredWaypoint } from "./types";

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/// GPX 1.1-route (rte + rtept per punt) — identiek aan lib/gpx.dart van de app.
export function buildGpx(name: string, wps: StoredWaypoint[]): string {
  const b: string[] = [];
  b.push('<?xml version="1.0" encoding="UTF-8"?>');
  b.push('<gpx version="1.1" creator="Rally" xmlns="http://www.topografix.com/GPX/1/1">');
  b.push("  <rte>");
  b.push(`    <name>${esc(name)}</name>`);
  for (const w of wps) {
    b.push(`    <rtept lat="${w.lat}" lon="${w.lng}">`);
    if (w.name) b.push(`      <name>${esc(w.name)}</name>`);
    b.push(`      <type>${esc(w.type)}</type>`);
    b.push("    </rtept>");
  }
  b.push("  </rte>");
  b.push("</gpx>");
  return b.join("\n");
}

/// KML: routelijn + een Placemark per waypoint.
export function buildKml(name: string, wps: StoredWaypoint[]): string {
  const b: string[] = [];
  b.push('<?xml version="1.0" encoding="UTF-8"?>');
  b.push('<kml xmlns="http://www.opengis.net/kml/2.2"><Document>');
  b.push(`<name>${esc(name)}</name>`);
  b.push("<Placemark><name>Route</name><LineString><tessellate>1</tessellate><coordinates>");
  b.push(wps.map((w) => `${w.lng},${w.lat},0`).join(" "));
  b.push("</coordinates></LineString></Placemark>");
  for (const w of wps) {
    b.push(
      `<Placemark><name>${esc(w.name || w.type)}</name>` +
        `<Point><coordinates>${w.lng},${w.lat},0</coordinates></Point></Placemark>`
    );
  }
  b.push("</Document></kml>");
  return b.join("\n");
}

export function download(filename: string, text: string, mime: string) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/// Leest een GPX/KML-bestand en geeft geordende waypoints terug om te bewerken.
/// Losse punten (wpt/rtept/placemark) hebben voorrang; anders de eerste lijn,
/// gesampled tot max 60 punten zodat het bewerkbaar blijft.
export async function parseRouteFile(file: File): Promise<StoredWaypoint[]> {
  const text = await file.text();
  const doc = new DOMParser().parseFromString(text, "application/xml");
  const isKml = /\.kml$/i.test(file.name) || text.includes("<kml");
  const geo = isKml ? kml(doc) : gpx(doc);

  const points: [number, number][] = [];
  for (const f of geo.features ?? []) {
    if (f.geometry?.type === "Point") points.push(f.geometry.coordinates as [number, number]);
  }
  if (points.length === 0) {
    for (const f of geo.features ?? []) {
      const g = f.geometry;
      if (g?.type === "LineString") {
        for (const c of g.coordinates) points.push(c as [number, number]);
        break;
      }
      if (g?.type === "MultiLineString") {
        for (const line of g.coordinates) for (const c of line) points.push(c as [number, number]);
        break;
      }
    }
  }

  const capped = samplePoints(points, 60);
  return capped.map((c, i) => ({
    lng: c[0],
    lat: c[1],
    type: i === 0 ? "start" : i === capped.length - 1 ? "finish" : "checkpoint",
    name: "",
    note: "",
  }));
}

function samplePoints(pts: [number, number][], max: number): [number, number][] {
  if (pts.length <= max) return pts;
  const out: [number, number][] = [];
  const step = (pts.length - 1) / (max - 1);
  for (let i = 0; i < max; i++) out.push(pts[Math.round(i * step)]);
  return out;
}
