import { describe, expect, it } from "vitest";
import {
  computeBearingDegrees,
  haversineDistanceMeters,
  toCoarseDirectionSector,
  toDistanceBand,
  validateGpsAccuracy,
} from "../shared/geo.js";

describe("Geospatial radar math & anti-triangulation", () => {
  it("computes accurate Haversine distances and 25m discovery threshold", () => {
    const origin = { lat: 12.9763, lon: 77.5929 };
    const closeSpot = { lat: 12.97641, lon: 77.59294 }; // ~13m away
    const outsideSpot = { lat: 12.9766, lon: 77.5929 }; // ~33m away

    const dClose = haversineDistanceMeters(origin.lat, origin.lon, closeSpot.lat, closeSpot.lon);
    const dOut = haversineDistanceMeters(origin.lat, origin.lon, outsideSpot.lat, outsideSpot.lon);

    expect(dClose).toBeLessThan(25);
    expect(dOut).toBeGreaterThan(25);

    expect(toDistanceBand(dClose, 25).withinDiscoveryRange).toBe(true);
    expect(toDistanceBand(dClose, 25).state).toBe("discovery_range");

    expect(toDistanceBand(dOut, 25).withinDiscoveryRange).toBe(false);
    expect(toDistanceBand(dOut, 25).state).toBe("very_close");
  });

  it("quantizes compass bearing into 8 coarse sectors", () => {
    const bearingNE = computeBearingDegrees(12.97, 77.59, 12.975, 77.595);
    expect(toCoarseDirectionSector(bearingNE).label).toBe("NE");
  });

  it("rejects poor GPS accuracy (> 65m) and invalid coordinates", () => {
    expect(validateGpsAccuracy(120).ok).toBe(false);
    expect(validateGpsAccuracy(0).ok).toBe(false);
    expect(validateGpsAccuracy(18).ok).toBe(true);
    expect(() => haversineDistanceMeters(95, 0, 12, 77)).toThrow();
  });
});
