export function onRequestGet({ request }) {
  const cf = request.cf || {};
  const latitude = Number(cf.latitude);
  const longitude = Number(cf.longitude);
  const available = Number.isFinite(latitude) && Number.isFinite(longitude);

  return new Response(
    JSON.stringify({
      available,
      latitude: available ? latitude : null,
      longitude: available ? longitude : null,
      city: typeof cf.city === "string" && cf.city.trim() ? cf.city.trim() : null,
      region: typeof cf.region === "string" && cf.region.trim() ? cf.region.trim() : null,
      country: typeof cf.country === "string" && cf.country.trim() ? cf.country.trim() : null,
      source: "cloudflare_edge",
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      },
    }
  );
}
