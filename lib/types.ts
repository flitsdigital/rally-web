// Datamodel — gespiegeld van de mobiele app (lib/models.dart). Niet forken.

export type WaypointType = "start" | "checkpoint" | "finish";

// Zoals opgeslagen in routes.waypoints (jsonb). Exact het app-formaat.
export interface StoredWaypoint {
  lng: number;
  lat: number;
  type: WaypointType;
  name: string;
  note: string;
}

// In de editor: idem + een client-side id voor keying/selectie/DnD (niet opgeslagen).
export interface Waypoint extends StoredWaypoint {
  _id: string;
}

export type AnnotationType =
  | "uitzicht"
  | "tankstop"
  | "waarschuwing"
  | "checkpoint"
  | "overig";

export interface Annotation {
  id: string; // db-uuid; nog niet opgeslagen begint met "tmp:"
  route_id: string;
  lat: number;
  lng: number;
  type: AnnotationType;
  title: string;
  note: string | null;
  sort_order: number;
}

export interface Group {
  id: string;
  name: string;
  owner_id: string;
  join_code: string;
  description: string | null;
  color: string | null;
  avatar_url: string | null;
}

export interface Membership {
  group_id: string;
  user_id: string;
  display_name: string | null;
  role: "owner" | "member";
  color: string | null;
}

export interface LivePosition {
  group_id: string;
  user_id: string;
  updated_at: string;
  lat: number;
  lng: number;
  heading: number | null;
  speed: number | null;
}

export interface Car {
  id: string;
  user_id: string;
  make: string | null;
  model: string | null;
  variant: string | null;
  hp: number | null;
  plate: string | null;
  photos: string[];
  created_at: string;
}

export interface RouteRow {
  id: string;
  group_id: string;
  name: string | null;
  status: "draft" | "active";
  waypoints: StoredWaypoint[];
  created_by: string | null;
  created_at: string;
}

// ── Stijl-tokens (feature 5 van de app) ────────────────────────────────────
export const WP_COLOR: Record<WaypointType, string> = {
  start: "#22c55e",
  checkpoint: "#f59e0b",
  finish: "#ef4444",
};
export const WP_LABEL: Record<WaypointType, string> = {
  start: "Start",
  checkpoint: "Checkpoint",
  finish: "Finish",
};

export const AN_COLOR: Record<AnnotationType, string> = {
  uitzicht: "#38bdf8",
  tankstop: "#a3e635",
  waarschuwing: "#f59e0b",
  checkpoint: "#f472b6",
  overig: "#a1a1aa",
};
export const AN_ICON: Record<AnnotationType, string> = {
  uitzicht: "🌄",
  tankstop: "⛽",
  waarschuwing: "⚠️",
  checkpoint: "🚩",
  overig: "📌",
};
export const AN_LABEL: Record<AnnotationType, string> = {
  uitzicht: "Uitzicht",
  tankstop: "Tankstop",
  waarschuwing: "Waarschuwing",
  checkpoint: "Checkpoint",
  overig: "Overig",
};

export const LIME = "#a3e635";

// Kleur-palet voor profiel / groep-thema / lid-kleur (werkt op de donkere bg).
export const PALETTE = [
  "#a3e635", "#22c55e", "#14b8a6", "#38bdf8", "#3b82f6", "#8b5cf6",
  "#ec4899", "#f472b6", "#ef4444", "#f97316", "#f59e0b", "#eab308",
];

// Veilige weergavekleur: gebruik de gekozen kleur, val terug op lime.
export const asColor = (c: string | null | undefined) => c || LIME;

// Deterministische kleur uit een seed (naam/id) — zo krijgt elk lid zonder
// eigen kleur toch een eigen, herkenbare tint i.p.v. allemaal lime.
export function deriveColor(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

let _n = 0;
export const tmpId = (prefix = "wp") =>
  `${prefix}:${Date.now().toString(36)}:${(_n++).toString(36)}`;
