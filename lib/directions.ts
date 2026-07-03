// Mapbox Directions — waypoints → gesnapte rijlijn. Zelfde API als de app.
const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN!;

export interface DirLine {
  coords: [number, number][]; // [lng,lat] gesnapt op het wegennet
  legOfCoord: number[]; // leg-index (segment tussen waypoint i en i+1) per coord
  distanceM: number;
  durationS: number;
  legs: { distanceM: number; durationS: number }[]; // per segment (waypoint i → i+1)
}

export async function fetchDirections(
  points: { lng: number; lat: number }[],
  signal?: AbortSignal
): Promise<DirLine | null> {
  if (points.length < 2) return null;
  const coordStr = points.map((p) => `${p.lng},${p.lat}`).join(";");
  const url =
    `https://api.mapbox.com/directions/v5/mapbox/driving/${coordStr}` +
    `?geometries=geojson&overview=full&steps=true&language=nl&access_token=${TOKEN}`;
  const res = await fetch(url, { signal });
  if (!res.ok) return null;
  const data = await res.json();
  const route = data.routes?.[0];
  if (!route) return null;

  // Bouw de lijn uit leg→step-geometrieën, zodat elke coord een leg-index draagt.
  // Die leg-index gebruikt de line-drag om te weten tussen wélke twee waypoints
  // een nieuw punt ingevoegd moet worden.
  const coords: [number, number][] = [];
  const legOfCoord: number[] = [];
  const legs = route.legs ?? [];
  for (let i = 0; i < legs.length; i++) {
    for (const step of legs[i].steps ?? []) {
      for (const c of step.geometry?.coordinates ?? []) {
        const last = coords[coords.length - 1];
        if (last && last[0] === c[0] && last[1] === c[1]) continue; // step-grenzen overlappen
        coords.push([c[0], c[1]]);
        legOfCoord.push(i);
      }
    }
  }
  if (coords.length === 0 && route.geometry?.coordinates) {
    for (const c of route.geometry.coordinates as [number, number][]) {
      coords.push([c[0], c[1]]);
      legOfCoord.push(0);
    }
  }
  return {
    coords,
    legOfCoord,
    distanceM: route.distance ?? 0,
    durationS: route.duration ?? 0,
    legs: (route.legs ?? []).map((l: { distance?: number; duration?: number }) => ({
      distanceM: l.distance ?? 0,
      durationS: l.duration ?? 0,
    })),
  };
}

export function fmtDistance(m: number): string {
  return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
}
export function fmtDuration(s: number): string {
  const min = Math.round(s / 60);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} u ${min % 60} min`;
}
