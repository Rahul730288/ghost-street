export type RadarSignalState =
  | "discovery_range"
  | "very_close"
  | "approaching"
  | "far"
  | "out_of_range";

export interface CoarseSector {
  label: "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";
  angleDeg: number;
}

export interface DistanceBandResult {
  state: RadarSignalState;
  bandLabel: string;
  approxMeters: number | null;
  signalStrength: number;
  withinDiscoveryRange: boolean;
}

export const EARTH_RADIUS_METERS: number;
export const DEFAULT_DISCOVERY_RADIUS_METERS: number;
export const MAX_SCAN_RADIUS_METERS: number;
export const MAX_ACCEPTABLE_GPS_ACCURACY_METERS: number;

export function isValidCoordinate(lat: number, lon: number): boolean;
export function validateGpsAccuracy(
  accuracyMeters: number,
  maxAllowed?: number
): { ok: boolean; code: string; message: string };
export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number;
export function computeBearingDegrees(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number;
export function toCoarseDirectionSector(bearingDegrees: number): CoarseSector;
export function toDistanceBand(
  distanceMeters: number,
  discoveryRadiusMeters?: number
): DistanceBandResult;
