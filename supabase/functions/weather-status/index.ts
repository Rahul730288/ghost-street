import { corsHeaders, jsonResponse } from "../_shared/cors.ts";

function classifyMetar(wxRaw: string) {
  const tokens = wxRaw.toUpperCase();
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

  return { isRaining, isFoggy, severeWeatherWarning, condition };
}

function classifyMetNo(sym: string) {
  const code = sym.toLowerCase();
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

  return { isRaining, isFoggy, severeWeatherWarning, condition };
}

function condLabel(cond: string) {
  const map: Record<string, string> = {
    rain: "Rain",
    drizzle: "Drizzle",
    fog: "Fog / Mist",
    thunderstorm: "Thunderstorm",
    clouds: "Cloudy",
    clear: "Clear Sky",
  };
  return map[cond] ?? "Clear Sky";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const url = new URL(req.url);
  let lat = Number(url.searchParams.get("lat") ?? "NaN");
  let lon = Number(url.searchParams.get("lon") ?? "NaN");
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    try {
      const body = await req.json();
      lat = Number(body?.lat ?? 12.9763);
      lon = Number(body?.lon ?? 77.5929);
    } catch {
      lat = 12.9763;
      lon = 77.5929;
    }
  }
  const ua = Deno.env.get("WEATHER_USER_AGENT") ?? "Sooril/1.0 (https://ghost-street.pages.dev)";
  const provider = Deno.env.get("WEATHER_PROVIDER") ?? "aviationweather";

  if (provider === "disabled") {
    return jsonResponse({
      serverNowUtc: new Date().toISOString(),
      weather: {
        available: false,
        sourceKind: "unavailable",
        providerName: "None",
        condition: null,
        temperatureC: null,
        isRaining: false,
        isFoggy: false,
        severeWeatherWarning: false,
        summary: "Weather verification unavailable",
      },
    });
  }

  try {
    const metarRes = await fetch(
      `https://aviationweather.gov/api/data/metar?bbox=${(lat - 0.65).toFixed(4)},${(lon - 0.65).toFixed(4)},${(lat + 0.65).toFixed(4)},${(lon + 0.65).toFixed(4)}&format=json`,
      { headers: { "User-Agent": ua, Accept: "application/json" } }
    );
    if (metarRes.ok) {
      const list = await metarRes.json();
      if (Array.isArray(list) && list.length > 0) {
        let best = list[0];
        let bestDist = Infinity;
        for (const s of list) {
          if (typeof s.lat === "number" && typeof s.lon === "number") {
            const d = Math.hypot(s.lat - lat, s.lon - lon);
            if (d < bestDist) {
              bestDist = d;
              best = s;
            }
          }
        }
        const parsed = classifyMetar(`${best.wxString ?? ""} ${best.rawOb ?? ""}`);
        const tempVal = typeof best.temp === "number" && Number.isFinite(best.temp) ? Math.round(best.temp) : null;
        return jsonResponse({
          serverNowUtc: new Date().toISOString(),
          weather: {
            available: true,
            sourceKind: "observation",
            providerName: "NOAA Aviation Weather Center (METAR)",
            observedAtUtc:
              typeof best.obsTime === "number"
                ? new Date(best.obsTime * 1000).toISOString()
                : best.reportTime ?? new Date().toISOString(),
            stationId: best.icaoId ?? "LOCAL",
            condition: parsed.condition,
            temperatureC: tempVal,
            isRaining: parsed.isRaining,
            isFoggy: parsed.isFoggy,
            severeWeatherWarning: parsed.severeWeatherWarning,
            summary: best.wxString
              ? `${condLabel(parsed.condition)} (${best.wxString}) at ${best.icaoId ?? "local"}${tempVal !== null ? ` · ${tempVal}°C` : ""}`
              : `${condLabel(parsed.condition)} observed at ${best.icaoId ?? "local"}${tempVal !== null ? ` · ${tempVal}°C` : ""}`,
          },
        });
      }
    }
  } catch {
    // Fall through to MET Norway forecast fallback
  }

  try {
    const metNoRes = await fetch(
      `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`,
      { headers: { "User-Agent": ua, Accept: "application/json" } }
    );
    if (metNoRes.ok) {
      const data = await metNoRes.json();
      const first = data?.properties?.timeseries?.[0];
      const sym = String(first?.data?.next_1_hours?.summary?.symbol_code ?? "");
      const parsed = classifyMetNo(sym || "clearsky");
      const rawTemp = first?.data?.instant?.details?.air_temperature;
      const tempVal = typeof rawTemp === "number" && Number.isFinite(rawTemp) ? Math.round(rawTemp) : null;
      return jsonResponse({
        serverNowUtc: new Date().toISOString(),
        weather: {
          available: true,
          sourceKind: "forecast",
          providerName: "MET Norway Locationforecast 2.0 (CC BY 4.0 — Forecast)",
          observedAtUtc: first?.time ?? new Date().toISOString(),
          stationId: null,
          condition: parsed.condition,
          temperatureC: tempVal,
          isRaining: parsed.isRaining,
          isFoggy: parsed.isFoggy,
          severeWeatherWarning: parsed.severeWeatherWarning,
          summary: `${condLabel(parsed.condition)} forecast${tempVal !== null ? ` · ${tempVal}°C` : ""}`,
        },
      });
    }
  } catch {
    // Fall through to unavailable
  }

  return jsonResponse({
    serverNowUtc: new Date().toISOString(),
    weather: {
      available: false,
      sourceKind: "unavailable",
      providerName: "None",
      condition: null,
      temperatureC: null,
      isRaining: false,
      isFoggy: false,
      severeWeatherWarning: false,
      summary: "Weather verification is temporarily unavailable.",
    },
  });
});
