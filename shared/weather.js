// Weather verification helpers: separates real observations (NOAA METAR) from
// forecasts (MET Norway CC BY 4.0), extracts canonical live condition + temp,
// caches responses, and fails safely when unavailable.

export const WEATHER_CACHE_TTL_MS = 15 * 60 * 1000;

export function parseMetarPhenomena(wxString = "", rawOb = "") {
  const tokens = `${wxString || ""} ${rawOb || ""}`.toUpperCase();
  const isThunderstorm = /(^|\s)[+-]?(TS)(\w*)(\s|$)/.test(tokens);
  const isDrizzling = /(^|\s)[+-]?(FZ)?(DZ)(\s|$)/.test(tokens);
  const isRaining = /(^|\s)[+-]?(SH|TS|FZ)?(RA|DZ|GR|GS)(\s|$)/.test(tokens);
  const isFoggy = /(^|\s)[+-]?(MI|BC|PR|DR|BL|FZ)?(FG|BR|HZ)(\s|$)/.test(tokens);
  const isCloudy = /(^|\s)(BKN|OVC)\d{3}(\s|$)/.test(tokens);
  const severeWeatherWarning = /(^|\s)[+-]?(TS|SQ|FC|DS|SS|GR)(\w*)(\s|$)/.test(tokens);

  let condition = "clear";
  if (isThunderstorm) condition = "thunderstorm";
  else if (/(^|\s)[+-]?(SH|FZ)?(RA|GR|GS)(\s|$)/.test(tokens)) condition = "rain";
  else if (isDrizzling) condition = "drizzle";
  else if (isFoggy) condition = "fog";
  else if (isCloudy) condition = "clouds";

  return { isRaining, isFoggy, isDrizzling, isThunderstorm, isCloudy, condition, severeWeatherWarning };
}

export function parseMetNorwaySymbol(symbolCode = "") {
  const code = String(symbolCode).toLowerCase();
  const isThunderstorm = code.includes("thunder");
  const isDrizzling = code.includes("drizzle");
  const isRaining = code.includes("rain") || code.includes("sleet") || isDrizzling;
  const isFoggy = code.includes("fog");
  const isCloudy = code.includes("cloud") || code.includes("overcast");
  const severeWeatherWarning = isThunderstorm || code.includes("heavyrain");

  let condition = "clear";
  if (isThunderstorm) condition = "thunderstorm";
  else if (code.includes("rain") || code.includes("sleet")) condition = "rain";
  else if (isDrizzling) condition = "drizzle";
  else if (isFoggy) condition = "fog";
  else if (isCloudy) condition = "clouds";

  return { isRaining, isFoggy, isDrizzling, isThunderstorm, isCloudy, condition, severeWeatherWarning };
}

export function weatherConditionLabel(condition = "clear") {
  switch (String(condition).toLowerCase()) {
    case "rain":
      return "Rain";
    case "drizzle":
      return "Drizzle";
    case "fog":
      return "Fog / Mist";
    case "thunderstorm":
      return "Thunderstorm";
    case "clouds":
      return "Cloudy";
    case "clear":
    default:
      return "Clear Sky";
  }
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
      "User-Agent": userAgent || "Sooril/1.0 (https://ghost-street.pages.dev)",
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
  const tempVal = typeof best.temp === "number" && Number.isFinite(best.temp) ? Math.round(best.temp) : null;

  return {
    available: true,
    sourceKind: "observation",
    providerName: "NOAA Aviation Weather Center (METAR)",
    observedAtUtc: obsIso,
    stationId: best.icaoId || "UNKNOWN",
    condition: parsed.condition,
    temperatureC: tempVal,
    isRaining: parsed.isRaining,
    isFoggy: parsed.isFoggy,
    severeWeatherWarning: parsed.severeWeatherWarning,
    summary: best.wxString
      ? `${weatherConditionLabel(parsed.condition)} (${best.wxString}) at ${best.icaoId || "local"}${tempVal !== null ? ` · ${tempVal}°C` : ""}`
      : `${weatherConditionLabel(parsed.condition)} observed at ${best.icaoId || "local"}${tempVal !== null ? ` · ${tempVal}°C` : ""}`,
  };
}

/**
 * Fetches MET Norway Locationforecast 2.0 (NLOD 2.0 / CC BY 4.0) as labelled model forecast.
 */
export async function fetchMetNoForecast(lat, lon, userAgent, fetchImpl = fetch) {
  const url = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`;
  const response = await fetchImpl(url, {
    headers: {
      "User-Agent": userAgent || "Sooril/1.0 (https://ghost-street.pages.dev)",
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(`MET Norway upstream returned HTTP ${response.status}`);
  }

  const data = await response.json();
  const firstEntry = data?.properties?.timeseries?.[0];
  const rawSym = firstEntry?.data?.next_1_hours?.summary?.symbol_code || "";
  const fogFrac = firstEntry?.data?.instant?.details?.fog_area_fraction ?? 0;
  const symbolCode = rawSym || (fogFrac > 40 ? "fog" : "clearsky");
  const parsed = parseMetNorwaySymbol(symbolCode);
  const rawTemp = firstEntry?.data?.instant?.details?.air_temperature;
  const tempVal = typeof rawTemp === "number" && Number.isFinite(rawTemp) ? Math.round(rawTemp) : null;

  return {
    available: true,
    sourceKind: "forecast",
    providerName: "MET Norway Locationforecast 2.0 (CC BY 4.0 — Forecast)",
    observedAtUtc: firstEntry?.time || new Date().toISOString(),
    stationId: null,
    condition: parsed.condition,
    temperatureC: tempVal,
    isRaining: parsed.isRaining,
    isFoggy: parsed.isFoggy,
    severeWeatherWarning: parsed.severeWeatherWarning,
    summary: `${weatherConditionLabel(parsed.condition)} forecast${tempVal !== null ? ` · ${tempVal}°C` : ""} (${symbolCode.replace(/_/g, " ")})`,
  };
}

export function buildUnavailableWeatherStatus(reason = "Weather verification is temporarily unavailable.") {
  return {
    available: false,
    sourceKind: "unavailable",
    providerName: "None",
    observedAtUtc: null,
    stationId: null,
    condition: null,
    temperatureC: null,
    isRaining: false,
    isFoggy: false,
    severeWeatherWarning: false,
    summary: "Weather verification unavailable",
    message: reason,
  };
}
