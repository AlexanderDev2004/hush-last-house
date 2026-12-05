import {
  DOORS, ENTRY_POINTS, FURNITURE, HIDE_SPOTS, LIGHTS, ROOMS, WINDOWS,
} from "./map.ts";
import type { MapDefinition } from "./types.ts";
import { SCHOOL_MAP } from "./maps/school.ts";
import { OFFICE_MAP } from "./maps/office.ts";
import { RETAIL_MAP } from "./maps/retail.ts";
import { CLINIC_MAP } from "./maps/clinic.ts";
import { HOTEL_MAP } from "./maps/hotel.ts";

/**
 * The map registry. The Last House keeps its original hand-painted level and
 * its 75/210 timing. Every other location declares its own preparation and hunt
 * lengths because a five-room clinic and a twenty-three-room school cannot share
 * one clock.
 */
export const RESIDENCE_MAP: MapDefinition = {
  id: "residence",
  name: "The Last House",
  subtitle: "The original residence",
  description: "The original 27-room mansion: a west bedroom wing, a central hall, and a service wing that always feels occupied.",
  size: "small",
  theme: "residence",
  timings: {
    prepSeconds: 75,
    huntSeconds: 210,
    practicePrepSeconds: 45,
    practiceHuntSeconds: 180,
  },
  rooms: ROOMS,
  furniture: FURNITURE,
  doors: DOORS,
  windows: WINDOWS,
  hideSpots: HIDE_SPOTS,
  lights: LIGHTS,
  entryPoints: ENTRY_POINTS,
  survivorSpawns: [
    { x: 1250, y: 1215 },
    { x: 1180, y: 1190 },
    { x: 1330, y: 1190 },
    { x: 1205, y: 1025 },
    { x: 1305, y: 1025 },
  ],
  bounds: { x0: -260, y0: -380, x1: 2580, y1: 1520 },
  image: { x0: -420, y0: -520, w: 3400, h: 2220 },
};

export const MAPS = {
  residence: RESIDENCE_MAP,
  school: SCHOOL_MAP,
  office: OFFICE_MAP,
  retail: RETAIL_MAP,
  clinic: CLINIC_MAP,
  hotel: HOTEL_MAP,
} satisfies Record<string, MapDefinition>;

export type MapId = keyof typeof MAPS;

export const MAP_LIST: MapDefinition[] = [
  RESIDENCE_MAP, SCHOOL_MAP, OFFICE_MAP, RETAIL_MAP, CLINIC_MAP, HOTEL_MAP,
];

export const DEFAULT_MAP_ID: MapId = "residence";

export function isMapId(value: unknown): value is MapId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(MAPS, value);
}

export function getMap(id: string | undefined | null): MapDefinition {
  return isMapId(id) ? MAPS[id] : MAPS[DEFAULT_MAP_ID];
}

export function mapName(id: string | undefined | null): string {
  return getMap(id).name;
}

export function randomMapId(): MapId {
  return MAP_LIST[Math.floor(Math.random() * MAP_LIST.length)].id as MapId;
}
