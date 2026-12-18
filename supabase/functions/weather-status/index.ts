import { corsHeaders, jsonResponse } from "../_shared/cors.ts";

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
  const ua = Deno.env.get("WEATHER_USER_AGENT") ?? "GhostStreet/1.0";
  const provider = Deno.env.get("WEATHER_PROVIDER") ?? "aviationweather";

  if (provider === "disabled") {
    return jsonResponse({
      serverNowUtc: new Date().toISOString(),
      weather: {
        available: false,
        sourceKind: "unavailable",
        providerName: "None",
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
        const best = list[0];
        const wx = `${best.wxString ?? ""} ${best.rawOb ?? ""}`.toUpperCase();
        const isRaining = /(^|\s)[+-]?(SH|TS|FZ)?(RA|DZ|GR|GS)(\s|$)/.test(wx);
        const isFoggy = /(^|\s)[+-]?(MI|BC|PR|FZ)?(FG|BR)(\s|$)/.test(wx);
        const severeWeatherWarning = /(^|\s)[+-]?(TS|SQ|FC|DS|SS|GR)(\w*)(\s|$)/.test(wx);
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
            isRaining,
            isFoggy,
            severeWeatherWarning,
            summary: best.wxString
              ? `Observed ${best.wxString} at station ${best.icaoId ?? "local"}`
              : `Clear / no precipitation observed at station ${best.icaoId ?? "local"}`,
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
      const sym = String(first?.data?.next_1_hours?.summary?.symbol_code ?? "").toLowerCase();
      return jsonResponse({
        serverNowUtc: new Date().toISOString(),
        weather: {
          available: true,
          sourceKind: "forecast",
          providerName: "MET Norway Locationforecast 2.0 (CC BY 4.0 — Forecast)",
          observedAtUtc: first?.time ?? new Date().toISOString(),
          stationId: null,
          isRaining: sym.includes("rain") || sym.includes("drizzle"),
          isFoggy: sym.includes("fog"),
          severeWeatherWarning: sym.includes("thunder"),
          summary: sym ? `1-hour forecast indicates: ${sym.replace(/_/g, " ")}` : "1-hour forecast clear",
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
      isRaining: false,
      isFoggy: false,
      severeWeatherWarning: false,
      summary: "Weather verification is temporarily unavailable.",
    },
  });
});
