import type { WeatherStatus } from "./unlock";

export const WEATHER_CACHE_TTL_MS: number;

export function parseMetarPhenomena(
  wxString?: string,
  rawOb?: string
): { isRaining: boolean; isFoggy: boolean; severeWeatherWarning: boolean };

export function parseMetNorwaySymbol(
  symbolCode?: string
): { isRaining: boolean; isFoggy: boolean; severeWeatherWarning: boolean };

export function fetchMetarObservation(
  lat: number,
  lon: number,
  userAgent?: string,
  fetchImpl?: typeof fetch
): Promise<WeatherStatus | null>;

export function fetchMetNoForecast(
  lat: number,
  lon: number,
  userAgent?: string,
  fetchImpl?: typeof fetch
): Promise<WeatherStatus>;

export function buildUnavailableWeatherStatus(reason?: string): WeatherStatus;
