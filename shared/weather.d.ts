import type { WeatherCondition, WeatherStatus } from "./unlock";

export const WEATHER_CACHE_TTL_MS: number;

export function parseMetarPhenomena(
  wxString?: string,
  rawOb?: string
): {
  isRaining: boolean;
  isFoggy: boolean;
  isDrizzling: boolean;
  isThunderstorm: boolean;
  isCloudy: boolean;
  condition: WeatherCondition;
  severeWeatherWarning: boolean;
};

export function parseMetNorwaySymbol(
  symbolCode?: string
): {
  isRaining: boolean;
  isFoggy: boolean;
  isDrizzling: boolean;
  isThunderstorm: boolean;
  isCloudy: boolean;
  condition: WeatherCondition;
  severeWeatherWarning: boolean;
};

export function weatherConditionLabel(condition?: string | null): string;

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
