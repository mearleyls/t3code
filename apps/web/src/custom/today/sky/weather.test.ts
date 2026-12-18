import { describe, expect, it } from "vite-plus/test";

import {
  type ForecastJson,
  PLACE_KEY,
  type PlaceStorage,
  describeWeather,
  forecastUrl,
  geocodeUrl,
  hourLabel,
  loadPlace,
  parseForecast,
  parsePlaces,
  savePlace,
  weatherPage,
} from "./weather";

const FORECAST_JSON: ForecastJson = {
  current: { time: "2026-11-11T16:15", temperature_2m: 61.9, weather_code: 3, is_day: 1 },
  hourly: {
    time: [16, 17, 18, 19, 20, 21, 22, 23, 0, 1].map(
      (h, i) => `2026-11-${i < 8 ? 11 : 12}T${String(h).padStart(2, "0")}:00`,
    ),
    temperature_2m: [63, 57.8, 54.1, 52, 51, 50.4, 49, 48, 47.5, 47],
    weather_code: [3, 3, 61, 61, 95, 2, 1, 0, 0, 45],
    is_day: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
};

/** An in-memory stand-in for `localStorage`. */
function memoryStorage(): PlaceStorage & { items: Map<string, string> } {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
  };
}

describe("describeWeather", () => {
  it("names the weather in plain words, with day and night icons for clear skies", () => {
    expect(describeWeather(0)).toEqual({ label: "Sunny", icon: "☀️" });
    expect(describeWeather(0, false)).toEqual({ label: "Clear", icon: "🌙" });
    expect(describeWeather(3).label).toBe("Cloudy");
    expect(describeWeather(63).label).toBe("Rain");
    expect(describeWeather(95).label).toBe("Stormy");
    expect(describeWeather(73).label).toBe("Snow");
    expect(describeWeather(45).label).toBe("Foggy");
    expect(describeWeather(999).label).toBe("Unknown");
  });
});

describe("parseForecast", () => {
  it("takes the current conditions and the 8 hours after them, skipping the current hour", () => {
    const f = parseForecast(FORECAST_JSON);
    expect(f.now).toEqual({ time: "2026-11-11T16:15", temp: 61.9, code: 3, isDay: true });
    expect(f.next.map((h) => h.time)).toEqual([
      "2026-11-11T17:00",
      "2026-11-11T18:00",
      "2026-11-11T19:00",
      "2026-11-11T20:00",
      "2026-11-11T21:00",
      "2026-11-11T22:00",
      "2026-11-11T23:00",
      "2026-11-12T00:00",
    ]);
    expect(f.next[0]).toEqual({ time: "2026-11-11T17:00", temp: 57.8, code: 3, isDay: false });
  });

  it("labels hours on a 12-hour clock", () => {
    expect(hourLabel("2026-11-11T17:00")).toBe("5 PM");
    expect(hourLabel("2026-11-12T00:00")).toBe("12 AM");
    expect(hourLabel("2026-11-12T12:00")).toBe("12 PM");
  });
});

describe("Open-Meteo requests", () => {
  it("asks for the place's forecast in °F in its own time zone", () => {
    const url = new URL(
      forecastUrl({ name: "Hoboken", region: "", latitude: 40.74, longitude: -74.03 }),
    );
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      latitude: "40.74",
      longitude: "-74.03",
      temperature_unit: "fahrenheit",
      timezone: "auto",
    });
  });

  it("searches for the trimmed town name", () => {
    expect(new URL(geocodeUrl(" Hoboken ")).searchParams.get("name")).toBe("Hoboken");
  });

  it("turns a town search into places with their region", () => {
    expect(
      parsePlaces({
        results: [
          {
            name: "Hoboken",
            admin1: "New Jersey",
            country_code: "US",
            latitude: 40.74399,
            longitude: -74.03236,
          },
          { name: "Hoboken", country_code: "BE", latitude: 51.17611, longitude: 4.34844 },
        ],
      }),
    ).toEqual([
      { name: "Hoboken", region: "New Jersey, US", latitude: 40.74399, longitude: -74.03236 },
      { name: "Hoboken", region: "BE", latitude: 51.17611, longitude: 4.34844 },
    ]);
    expect(parsePlaces({})).toEqual([]);
  });

  it("links to weather.com at three decimal places", () => {
    expect(
      weatherPage({ name: "Hoboken", region: "", latitude: 40.74399, longitude: -74.03236 }),
    ).toBe("https://weather.com/weather/today/l/40.744,-74.032");
  });
});

describe("the saved place", () => {
  it("round-trips, and ignores anything that is not a place", () => {
    const storage = memoryStorage();
    expect(loadPlace(storage)).toBeNull();
    savePlace(
      { name: "Hoboken", region: "New Jersey, US", latitude: 40.7, longitude: -74 },
      storage,
    );
    expect(loadPlace(storage)?.name).toBe("Hoboken");
    storage.items.set(PLACE_KEY, '{"name":"x"}');
    expect(loadPlace(storage)).toBeNull();
    storage.items.set(PLACE_KEY, "not json");
    expect(loadPlace(storage)).toBeNull();
  });

  it("is lost quietly when storage refuses it", () => {
    const full: PlaceStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(() =>
      savePlace({ name: "Hoboken", region: "", latitude: 40.7, longitude: -74 }, full),
    ).not.toThrow();
  });
});
