// Weather verification helpers: separates real observations (NOAA METAR) from
// forecasts (MET Norway CC BY 4.0), caches responses, and fails safely when unavailable.

export const WEATHER_CACHE_TTL_MS = 15 * 60 * 1000;

export function parseMetarPhenomena(wxString = "", rawOb = "") {
  const tokens = `${wxString || ""} ${rawOb || ""}`.toUpperCase();
  const isRaining = /(^|\s)[+-]?(SH|TS|FZ)?(RA|DZ|GR|GS)(\s|$)/.test(tokens);
  const isFoggy = /(^|\s)[+-]?(MI|BC|PR|DR|BL|FZ)?(FG|BR)(\s|$)/.test(tokens);
  const severeWeatherWarning = /(^|\s)[+-]?(TS|SQ|FC|DS|SS|GR)(\w*)(\s|$)/.test(tokens);
  return { isRaining, isFoggy, severeWeatherWarning };
}

export function parseMetNorwaySymbol(symbolCode = "") {
  const code = String(symbolCode).toLowerCase();
  const isRaining = code.includes("rain") || code.includes("sleet") || code.includes("drizzle");
  const isFoggy = code.includes("fog");
  const severeWeatherWarning = code.includes("thunder") || code.includes("heavyrain");
  return { isRaining, isFoggy, severeWeatherWarning };
}

/**
 * Fetches live station METAR observation near (lat, lon) using NOAA Aviation Weather Center API.
 * Public domain US Govt data, no API key required, max 100 req/min fair use.
 */
export async function fetchMetarObservation(lat, lon, userAgent, fetchImpl = fetch) {
  const delta = 0.65;
  const minLat = Math.max(-90, lat - delta).toFixed(4);
  const maxLat = Math.min(90, lat + delta).toFixed(4);
  const minLon = Math.max(-180, lon - delta).toFixed(4);
  const maxLon = Math.min(180, lon + delta).toFixed(4);
  const url = `https://aviationweather.gov/api/data/metar?bbox=${minLat},${minLon},${maxLat},${maxLon}&format=json`;

  const response = await fetchImpl(url, {
    headers: {
      "User-Agent": userAgent || "GhostStreet/1.0 (https://ghoststreet.pages.dev)",
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(`METAR upstream returned HTTP ${response.status}`);
  }

  const list = await response.json();
  if (!Array.isArray(list) || list.length === 0) {
    return null;
  }

  // Pick closest station in bbox
  let best = list[0];
  let bestDist = Infinity;
  for (const station of list) {
    if (typeof station.lat === "number" && typeof station.lon === "number") {
      const d = Math.hypot(station.lat - lat, station.lon - lon);
      if (d < bestDist) {
        bestDist = d;
        best = station;
      }
    }
  }

  const parsed = parseMetarPhenomena(best.wxString || "", best.rawOb || "");
  const obsIso =
    typeof best.obsTime === "number"
      ? new Date(best.obsTime * 1000).toISOString()
      : best.reportTime || new Date().toISOString();

  return {
    available: true,
    sourceKind: "observation",
    providerName: "NOAA Aviation Weather Center (METAR)",
    observedAtUtc: obsIso,
    stationId: best.icaoId || "UNKNOWN",
    isRaining: parsed.isRaining,
    isFoggy: parsed.isFoggy,
    severeWeatherWarning: parsed.severeWeatherWarning,
    summary: best.wxString
      ? `Observed ${best.wxString} at station ${best.icaoId || "local"}`
      : `Clear / no precipitation observed at station ${best.icaoId || "local"}`,
  };
}

/**
 * Fetches MET Norway Locationforecast 2.0 (NLOD 2.0 / CC BY 4.0) as labelled model forecast.
 */
export async function fetchMetNoForecast(lat, lon, userAgent, fetchImpl = fetch) {
  const url = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`;
  const response = await fetchImpl(url, {
    headers: {
      "User-Agent": userAgent || "GhostStreet/1.0 (https://ghoststreet.pages.dev)",
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(`MET Norway upstream returned HTTP ${response.status}`);
  }

  const data = await response.json();
  const firstEntry = data?.properties?.timeseries?.[0];
  const symbolCode =
    firstEntry?.data?.next_1_hours?.summary?.symbol_code ||
    firstEntry?.data?.instant?.details?.fog_area_fraction > 40
      ? "fog"
      : "";
  const parsed = parseMetNorwaySymbol(symbolCode);

  return {
    available: true,
    sourceKind: "forecast",
    providerName: "MET Norway Locationforecast 2.0 (CC BY 4.0 — Forecast, not station observation)",
    observedAtUtc: firstEntry?.time || new Date().toISOString(),
    stationId: null,
    isRaining: parsed.isRaining,
    isFoggy: parsed.isFoggy,
    severeWeatherWarning: parsed.severeWeatherWarning,
    summary: symbolCode
      ? `1-hour forecast model indicates: ${symbolCode.replace(/_/g, " ")}`
      : "1-hour forecast model indicates dry/clear conditions",
  };
}

export function buildUnavailableWeatherStatus(reason = "Weather verification is temporarily unavailable.") {
  return {
    available: false,
    sourceKind: "unavailable",
    providerName: "None",
    observedAtUtc: null,
    stationId: null,
    isRaining: false,
    isFoggy: false,
    severeWeatherWarning: false,
    summary: "Weather verification unavailable",
    message: reason,
  };
}
