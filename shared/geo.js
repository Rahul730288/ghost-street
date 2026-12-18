// Shared geospatial distance & anti-triangulation radar math
// Used identically by the local API server, Supabase Edge Functions, and tests.

export const EARTH_RADIUS_METERS = 6371000;
export const DEFAULT_DISCOVERY_RADIUS_METERS = 25;
export const MAX_SCAN_RADIUS_METERS = 2500;
export const MAX_ACCEPTABLE_GPS_ACCURACY_METERS = 65;

const SECTORS = [
  { label: "N", angleDeg: 0 },
  { label: "NE", angleDeg: 45 },
  { label: "E", angleDeg: 90 },
  { label: "SE", angleDeg: 135 },
  { label: "S", angleDeg: 180 },
  { label: "SW", angleDeg: 225 },
  { label: "W", angleDeg: 270 },
  { label: "NW", angleDeg: 315 },
];

export function isValidCoordinate(lat, lon) {
  return (
    typeof lat === "number" &&
    typeof lon === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

export function validateGpsAccuracy(accuracyMeters, maxAllowed = MAX_ACCEPTABLE_GPS_ACCURACY_METERS) {
  if (typeof accuracyMeters !== "number" || !Number.isFinite(accuracyMeters) || accuracyMeters <= 0) {
    return {
      ok: false,
      code: "accuracy_unknown",
      message: "GPS signal did not report accuracy. Move to an open street and retry.",
    };
  }
  if (accuracyMeters > maxAllowed) {
    return {
      ok: false,
      code: "accuracy_poor",
      message: `GPS accuracy is currently ±${Math.round(accuracyMeters)}m (needs ±${maxAllowed}m or better). Step away from dense cover or enable precise location.`,
    };
  }
  return { ok: true, code: "accuracy_ok", message: `GPS precision ±${Math.round(accuracyMeters)}m` };
}

export function haversineDistanceMeters(lat1, lon1, lat2, lon2) {
  if (!isValidCoordinate(lat1, lon1) || !isValidCoordinate(lat2, lon2)) {
    throw new Error("Invalid coordinates supplied to Haversine calculation");
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const rLat1 = toRad(lat1);
  const rLat2 = toRad(lat2);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(rLat1) * Math.cos(rLat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

export function computeBearingDegrees(lat1, lon1, lat2, lon2) {
  if (!isValidCoordinate(lat1, lon1) || !isValidCoordinate(lat2, lon2)) {
    throw new Error("Invalid coordinates supplied to bearing calculation");
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const toDeg = (rad) => (rad * 180) / Math.PI;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLon = toRad(lon2 - lon1);

  const y = Math.sin(dLon) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/**
 * Quantizes bearing into an 8-sector compass wedge to avoid leaking exact coordinates
 * or allowing precise triangulation from public radar responses.
 */
export function toCoarseDirectionSector(bearingDegrees) {
  const normalized = ((bearingDegrees % 360) + 360) % 360;
  const index = Math.round(normalized / 45) % 8;
  return SECTORS[index];
}

/**
 * Maps exact server-computed distance into coarse signal states & quantized distance bands.
 * Never returns unrounded sub-5m distances outside discovery range.
 */
export function toDistanceBand(distanceMeters, discoveryRadiusMeters = DEFAULT_DISCOVERY_RADIUS_METERS) {
  if (!Number.isFinite(distanceMeters) || distanceMeters < 0) {
    return {
      state: "out_of_range",
      bandLabel: "No signal",
      approxMeters: null,
      signalStrength: 0,
      withinDiscoveryRange: false,
    };
  }
  if (distanceMeters <= discoveryRadiusMeters) {
    return {
      state: "discovery_range",
      bandLabel: `Within ${discoveryRadiusMeters}m · Ready to Reveal`,
      approxMeters: Math.max(5, Math.round(distanceMeters / 5) * 5),
      signalStrength: 1,
      withinDiscoveryRange: true,
    };
  }
  if (distanceMeters <= 75) {
    return {
      state: "very_close",
      bandLabel: "25m – 75m · Rapid Pulse",
      approxMeters: Math.round(distanceMeters / 10) * 10,
      signalStrength: 0.82,
      withinDiscoveryRange: false,
    };
  }
  if (distanceMeters <= 250) {
    return {
      state: "approaching",
      bandLabel: "75m – 250m · Signal Warming",
      approxMeters: Math.round(distanceMeters / 25) * 25,
      signalStrength: 0.54,
      withinDiscoveryRange: false,
    };
  }
  if (distanceMeters <= MAX_SCAN_RADIUS_METERS) {
    return {
      state: "far",
      bandLabel: "250m – 2.5km · Faint Echo",
      approxMeters: Math.round(distanceMeters / 50) * 50,
      signalStrength: 0.24,
      withinDiscoveryRange: false,
    };
  }
  return {
    state: "out_of_range",
    bandLabel: "Beyond 2.5km",
    approxMeters: null,
    signalStrength: 0,
    withinDiscoveryRange: false,
  };
}
