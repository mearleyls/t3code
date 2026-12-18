// oxlint-disable t3code/no-untranslated-copy -- private fork, English only
/** Weather from Open-Meteo (free, no key): the current conditions and the next hours, in °F. */

export interface Place {
  readonly name: string;
  readonly region: string;
  readonly latitude: number;
  readonly longitude: number;
}

export interface Hour {
  readonly time: string;
  readonly temp: number;
  readonly code: number;
  readonly isDay: boolean;
}

export interface Forecast {
  readonly now: Hour;
  readonly next: ReadonlyArray<Hour>;
}

export type Fetched<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: string };

/** The forecast for the place keyed `place` (see `placeKey`), or why it could not be read. */
export type ForecastRead =
  | { readonly kind: "loading" }
  | { readonly kind: "none" }
  | { readonly kind: "ready"; readonly place: string; readonly forecast: Forecast }
  | { readonly kind: "error"; readonly place: string; readonly message: string };

const FORECAST = "https://api.open-meteo.com/v1/forecast";
const GEOCODE = "https://geocoding-api.open-meteo.com/v1/search";
export const PLACE_KEY = "custom-today-weather-place";

export const NEXT_HOURS = 8;
export const WEATHER_POLL_MS = 15 * 60 * 1000;

/** A plain-words label and an icon for a WMO weather code, the scheme Open-Meteo uses. */
export function describeWeather(code: number, isDay = true): { label: string; icon: string } {
  if (code === 0) return isDay ? { label: "Sunny", icon: "☀️" } : { label: "Clear", icon: "🌙" };
  if (code === 1) {
    return isDay ? { label: "Mostly sunny", icon: "🌤️" } : { label: "Mostly clear", icon: "🌙" };
  }
  if (code === 2) return { label: "Partly cloudy", icon: "⛅" };
  if (code === 3) return { label: "Cloudy", icon: "☁️" };
  if (code === 45 || code === 48) return { label: "Foggy", icon: "🌫️" };
  if (code >= 51 && code <= 57) return { label: "Drizzle", icon: "🌦️" };
  if (code >= 61 && code <= 67) return { label: "Rain", icon: "🌧️" };
  if (code >= 71 && code <= 77) return { label: "Snow", icon: "🌨️" };
  if (code >= 80 && code <= 82) return { label: "Showers", icon: "🌦️" };
  if (code === 85 || code === 86) return { label: "Snow showers", icon: "🌨️" };
  if (code >= 95 && code <= 99) return { label: "Stormy", icon: "⛈️" };
  return { label: "Unknown", icon: "❔" };
}

/** "3 PM" from Open-Meteo's local "2026-11-11T15:00". */
export function hourLabel(time: string): string {
  const h = Number(time.slice(11, 13));
  return `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
}

export interface ForecastJson {
  readonly current: {
    readonly time: string;
    readonly temperature_2m: number;
    readonly weather_code: number;
    readonly is_day: number;
  };
  readonly hourly: {
    readonly time: ReadonlyArray<string>;
    readonly temperature_2m: ReadonlyArray<number>;
    readonly weather_code: ReadonlyArray<number>;
    readonly is_day: ReadonlyArray<number>;
  };
}

/** The current conditions and the `NEXT_HOURS` whole hours after them, in the place's local time. */
export function parseForecast(json: ForecastJson): Forecast {
  const c = json.current;
  const h = json.hourly;
  const next = h.time
    .map((time, i) => ({
      time,
      temp: h.temperature_2m[i] ?? Number.NaN,
      code: h.weather_code[i] ?? -1,
      isDay: h.is_day[i] === 1,
    }))
    .filter((x) => x.time > c.time)
    .slice(0, NEXT_HOURS);
  return {
    now: { time: c.time, temp: c.temperature_2m, code: c.weather_code, isDay: c.is_day === 1 },
    next,
  };
}

/** The forecast request for `place`: °F, in the place's own time zone, a little past `NEXT_HOURS`. */
export function forecastUrl(place: Place): string {
  const q = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    current: "temperature_2m,weather_code,is_day",
    hourly: "temperature_2m,weather_code,is_day",
    temperature_unit: "fahrenheit",
    timezone: "auto",
    forecast_hours: String(NEXT_HOURS + 2),
  });
  return `${FORECAST}?${q}`;
}

/** The geocoding request for up to five places named `name`. */
export function geocodeUrl(name: string): string {
  const q = new URLSearchParams({ name: name.trim(), count: "5", language: "en", format: "json" });
  return `${GEOCODE}?${q}`;
}

interface GeocodeJson {
  readonly results?: ReadonlyArray<{
    readonly name: string;
    readonly admin1?: string;
    readonly country_code?: string;
    readonly latitude: number;
    readonly longitude: number;
  }>;
}

/** The places in a geocoding answer, each with its state or province and country as the region. */
export function parsePlaces(json: GeocodeJson): Place[] {
  return (json.results ?? []).map((r) => ({
    name: r.name,
    region: [r.admin1, r.country_code].filter(Boolean).join(", "),
    latitude: r.latitude,
    longitude: r.longitude,
  }));
}

/** weather.com's page for the place, which the card opens. */
export function weatherPage(p: Place): string {
  return `https://weather.com/weather/today/l/${p.latitude.toFixed(3)},${p.longitude.toFixed(3)}`;
}

/** A key that names the place, for telling whose forecast is on screen. */
export function placeKey(p: Place): string {
  return `${p.latitude},${p.longitude}`;
}

async function getJson<T>(url: string): Promise<Fetched<T>> {
  let res: Response;
  try {
    res = await fetch(url);
  } catch {
    return { ok: false, error: "Open-Meteo could not be reached." };
  }
  if (!res.ok) return { ok: false, error: `Open-Meteo answered ${res.status}` };
  try {
    return { ok: true, value: (await res.json()) as T };
  } catch {
    return { ok: false, error: "Open-Meteo answered with something that is not JSON." };
  }
}

/** Up to five places matching a town name or ZIP code, for picking where the card reports. */
export async function searchPlaces(name: string): Promise<Fetched<Place[]>> {
  const json = await getJson<GeocodeJson>(geocodeUrl(name));
  return json.ok ? { ok: true, value: parsePlaces(json.value) } : json;
}

async function readForecast(place: Place): Promise<ForecastRead> {
  const json = await getJson<ForecastJson>(forecastUrl(place));
  return json.ok
    ? { kind: "ready", place: placeKey(place), forecast: parseForecast(json.value) }
    : { kind: "error", place: placeKey(place), message: json.error };
}

const readers = new Map<string, () => Promise<ForecastRead>>();

/** One read function per place, the same each time, as `usePolled` needs. */
export function forecastReader(place: Place): () => Promise<ForecastRead> {
  const key = placeKey(place);
  let read = readers.get(key);
  if (!read) {
    read = () => readForecast(place);
    readers.set(key, read);
  }
  return read;
}

/** The read for a card with no place chosen yet. */
export async function readNoPlace(): Promise<ForecastRead> {
  return { kind: "none" };
}

/** The part of `localStorage` the place uses, so tests can pass their own. */
export type PlaceStorage = Pick<Storage, "getItem" | "setItem">;

function browserStorage(): PlaceStorage | null {
  return typeof localStorage === "undefined" ? null : localStorage;
}

/** The saved place, or null when none is saved or what is saved is not a place. */
export function loadPlace(storage = browserStorage()): Place | null {
  try {
    const p: unknown = JSON.parse(storage?.getItem(PLACE_KEY) ?? "null");
    if (typeof p !== "object" || p === null) return null;
    const { name, region, latitude, longitude } = p as Record<string, unknown>;
    return typeof name === "string" && typeof latitude === "number" && typeof longitude === "number"
      ? { name, region: typeof region === "string" ? region : "", latitude, longitude }
      : null;
  } catch {
    return null;
  }
}

/** Saves the place; without storage it lasts until the window closes. */
export function savePlace(place: Place, storage = browserStorage()): void {
  try {
    storage?.setItem(PLACE_KEY, JSON.stringify(place));
  } catch {
    // Storage is full or blocked: the card still shows the place until the window closes.
  }
}
