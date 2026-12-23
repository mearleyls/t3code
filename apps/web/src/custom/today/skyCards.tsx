// oxlint-disable t3code/no-untranslated-copy -- private fork, English only
import { type FormEvent, useEffect, useRef, useState } from "react";

import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";

import { CardError, Empty, ReadError, TodayCard, rowClick } from "../TodayCard";
import { useTodayCollapse } from "../todayCollapse";
import { usePolled } from "../usePolled";
import { openIn } from "./openExternal";
import {
  CLOCK_SETTINGS_POLL_MS,
  type ClockOptions,
  clockParts,
  readClockOptions,
  untilNextMinute,
  zoneLabel,
} from "./sky/clock";
import {
  LATE_FETCH_MS,
  SCHEDULE_POLL_MS,
  type ScheduleRead,
  byStart,
  calendarDayPage,
  dayAt,
  hourOf,
  notOver,
  scheduleReader,
  syncCalendars,
  timeLabel,
} from "./sky/schedule";
import {
  type ForecastRead,
  type Place,
  WEATHER_POLL_MS,
  describeWeather,
  forecastReader,
  hourLabel,
  loadPlace,
  placeKey,
  readNoPlace,
  savePlace,
  searchPlaces,
  weatherPage,
} from "./sky/weather";

// The sky row's calendar, clock and weather cards.

/**
 * The clock's and weather's look, after Jarwin's synthwave cards in the theme's colors: a pink
 * edge and glow over a dusk-tinted card, a pink glowing title, and neon numerals in a gold to pink
 * gradient. Jarwin's grid floor and its fixed palette and condensed font are left out: they need
 * values outside the theme's tokens.
 */
const SYNTH =
  "rounded-2xl border-guest/50 bg-linear-to-b from-card via-primary/10 to-guest/20 shadow-lg shadow-guest/15";

/** A synth card's title: pink, uppercase, glowing. */
const SYNTH_TITLE =
  "text-sm font-bold tracking-widest text-guest uppercase text-shadow-sm text-shadow-guest/60";

/** Neon numerals: a sunset gradient with a pink glow. */
const NEON =
  "bg-linear-to-b from-warning from-10% to-guest to-85% bg-clip-text font-bold text-transparent tabular-nums drop-shadow-md drop-shadow-guest/50";

/** The current time, updated just after each minute boundary. */
function useMinute(): Date {
  const [now, setNow] = useState(() => new Date());
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the wall clock has no event to subscribe to
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const d = new Date();
      setNow(d);
      timer = setTimeout(tick, untilNextMinute(d));
    };
    timer = setTimeout(tick, untilNextMinute(new Date()));
    return () => clearTimeout(timer);
  }, []);
  return now;
}

const SCHEDULE_LOADING: ScheduleRead = { kind: "loading" };

/** One of the large arrows beside the schedule's day number, as Jarwin draws them. */
function DayArrow({
  label,
  glyph,
  onClick,
}: {
  label: string;
  glyph: string;
  onClick: () => void;
}) {
  return (
    <SharedTooltipTrigger
      label={label}
      render={
        <button
          type="button"
          aria-label={label}
          className="cursor-pointer rounded-lg px-1 pb-1 text-5xl leading-none text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          onClick={onClick}
        >
          {glyph}
        </button>
      }
    />
  );
}

/**
 * Today's schedule, or another day's reached with the arrows; today drops what has ended.
 * Reload also asks macOS to sync its calendars, then reads again when that is done and once
 * more a little later. Editing the calendar feeds stays in Jarwin.
 */
export function ScheduleCard() {
  const [offset, setOffset] = useState(0);
  const { value, reload } = usePolled(scheduleReader(offset), SCHEDULE_LOADING, SCHEDULE_POLL_MS);
  const [linkError, setLinkError] = useState("");
  const late = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** Bumped on each day change, so a sync that answers afterwards does not reread the old day. */
  const generation = useRef(0);
  const now = useMinute();
  const collapsed = useTodayCollapse((state) => state.collapsed.includes("schedule"));

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- clears the pending late reread when the card goes away
  useEffect(() => {
    const timers = late;
    return () => clearTimeout(timers.current);
  }, []);

  const shift = (by: -1 | 1) => {
    generation.current += 1;
    clearTimeout(late.current);
    setOffset((current) => current + by);
  };

  const reloadAll = async () => {
    const asked = generation.current;
    void syncCalendars().then((synced) => {
      if (synced.ok && generation.current === asked) void reload();
    });
    clearTimeout(late.current);
    late.current = setTimeout(() => {
      if (generation.current === asked) void reload();
    }, LATE_FETCH_MS);
    await reload();
  };

  const date = dayAt(offset, now);
  const isToday = offset === 0;
  // A read of another day shows as loading until this day's arrives.
  const day: ScheduleRead =
    value.kind !== "loading" && value.offset !== offset ? SCHEDULE_LOADING : value;
  const all = day.kind === "ready" ? byStart(day.timed) : [];
  const events = isToday ? notOver(all, hourOf(now)) : all;
  const openDay = () => {
    setLinkError("");
    openIn(calendarDayPage(date), setLinkError);
  };
  const weekday = date.toLocaleDateString("en-US", { weekday: "long" });
  const monthDay = date.toLocaleDateString("en-US", { month: "short", day: "numeric" });

  return (
    <TodayCard
      id="schedule"
      // Collapsed, the card loses the day number under the weekday, so the title carries the date.
      title={collapsed ? `${weekday} · ${monthDay}` : weekday}
      titleClassName="text-sm"
      onOpen={openDay}
      openLabel="Open this day in Google Calendar"
      onReload={reloadAll}
      tabs={
        <div className="flex items-center gap-0.5">
          <DayArrow label="Previous day" glyph="‹" onClick={() => shift(-1)} />
          <span className="text-5xl leading-none text-foreground tabular-nums">
            {date.getDate()}
            <span className="sr-only"> {monthDay}</span>
          </span>
          <DayArrow label="Next day" glyph="›" onClick={() => shift(1)} />
        </div>
      }
    >
      <div {...rowClick(openDay)} className="min-h-full cursor-pointer">
        {day.kind === "ready" && day.allDay.length > 0 ? (
          <ul className="mb-3 flex flex-wrap gap-1.5">
            {day.allDay.map((e) => (
              <li
                key={e.key}
                className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
              >
                {e.title}
              </li>
            ))}
          </ul>
        ) : null}
        {day.kind === "denied" ? (
          <Empty>
            Calendar access is off. Turn on Jarwin in System Settings → Privacy &amp; Security →
            Calendars.
          </Empty>
        ) : null}
        {day.kind === "error" ? (
          <ReadError message={day.message} unreachable={day.unreachable} />
        ) : null}
        {day.kind === "ready" && events.length === 0 ? (
          <Empty>
            {!isToday ? "No events." : all.length > 0 ? "Nothing left today." : "No events today."}
          </Empty>
        ) : null}
        {events.length > 0 ? (
          <ul className="flex flex-col gap-1.5">
            {events.map((e) => (
              <li
                key={e.key}
                data-color={e.color}
                className="group rounded-r-md border-l-3 px-2.5 py-1.5 data-[color=cornflower-blue]:border-info data-[color=cornflower-blue]:bg-info/12 data-[color=columbia-blue]:border-muted-foreground data-[color=columbia-blue]:bg-muted-foreground/12 data-[color=festival]:border-warning data-[color=festival]:bg-warning/12 data-[color=pantone-pink]:border-guest data-[color=pantone-pink]:bg-guest/12 data-[color=french-mauve]:border-primary data-[color=french-mauve]:bg-primary/12 data-[color=studio]:border-success data-[color=studio]:bg-success/12"
              >
                <div className="text-xs font-bold tracking-wider uppercase group-data-[color=cornflower-blue]:text-info-foreground group-data-[color=columbia-blue]:text-foreground group-data-[color=festival]:text-warning-foreground group-data-[color=pantone-pink]:text-guest-foreground group-data-[color=french-mauve]:text-primary group-data-[color=studio]:text-success-foreground">
                  {e.title}
                </div>
                <div className="text-xs text-foreground tabular-nums">
                  {timeLabel(e.start)} – {timeLabel(e.end)}
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        {linkError ? <CardError>{linkError}</CardError> : null}
      </div>
    </TodayCard>
  );
}

const NO_CLOCK_OPTIONS: ClockOptions = {};

/**
 * The time in large neon digits with a blinking colon, on Jarwin's synth backdrop, in the zone
 * and 12- or 24-hour form set on Jarwin's settings page. While those cannot be read it shows this
 * Mac's zone on a 12-hour face, without an error, as Jarwin's clock does.
 */
export function ClockCard() {
  const { value: clock, reload } = usePolled(
    readClockOptions,
    NO_CLOCK_OPTIONS,
    CLOCK_SETTINGS_POLL_MS,
  );
  const now = useMinute();
  const { time, meridiem } = clockParts(now, clock);
  const [h, m] = time.split(":");
  const zone = clock.timeZone ? zoneLabel(now, clock.timeZone) : undefined;

  return (
    <TodayCard
      id="clock"
      title="Clock"
      header="none"
      onReload={reload}
      className={SYNTH}
      bodyClassName="px-4.5 pt-4 pb-4.5"
    >
      <p className={SYNTH_TITLE}>
        Clock
        {zone ? <span className="text-xs opacity-80"> · {zone}</span> : null}
      </p>
      <p className="sr-only">{[time, meridiem].filter(Boolean).join(" ")}</p>
      <div aria-hidden className="flex items-baseline justify-center gap-2.5 pt-1.5 pb-5.5">
        <span className={`${NEON} text-7xl leading-none tracking-tight`}>
          {h}
          <span className="animate-pulse motion-reduce:animate-none">:</span>
          {m}
        </span>
        {meridiem ? (
          <span className="text-2xl font-bold text-info text-shadow-sm text-shadow-info/70">
            {meridiem}
          </span>
        ) : null}
      </div>
    </TodayCard>
  );
}

const FORECAST_LOADING: ForecastRead = { kind: "loading" };

/**
 * The weather where the user picked: now, then the next eight hours, from Open-Meteo every
 * fifteen minutes. The place is kept in this browser's storage; its name changes it. The title
 * and the body open the place's forecast on weather.com.
 */
export function WeatherCard() {
  const [place, setPlace] = useState<Place | null>(() => loadPlace());
  const [choosing, setChoosing] = useState(false);
  const [linkError, setLinkError] = useState("");
  const { value, reload } = usePolled(
    place ? forecastReader(place) : readNoPlace,
    FORECAST_LOADING,
    WEATHER_POLL_MS,
  );

  const pick = (p: Place) => {
    savePlace(p);
    setPlace(p);
    setChoosing(false);
  };

  const showing = place && !choosing ? place : null;
  const openForecast = showing
    ? () => {
        setLinkError("");
        openIn(weatherPage(showing), setLinkError);
      }
    : undefined;
  // A forecast for another place shows as loading until this place's arrives.
  const forecast: ForecastRead =
    showing && (value.kind === "ready" || value.kind === "error")
      ? value.place === placeKey(showing)
        ? value
        : FORECAST_LOADING
      : value;

  return (
    <TodayCard
      id="weather"
      title="Weather"
      header="none"
      onReload={reload}
      className={SYNTH}
      bodyClassName="px-4.5 pt-4 pb-4.5"
    >
      <header className="flex items-baseline justify-between gap-2">
        {showing && openForecast ? (
          <SharedTooltipTrigger
            label={`Open the ${showing.name} forecast on weather.com`}
            render={
              <button
                type="button"
                className={`${SYNTH_TITLE} cursor-pointer hover:underline`}
                onClick={openForecast}
              >
                Weather
              </button>
            }
          />
        ) : (
          <span className={SYNTH_TITLE}>Weather</span>
        )}
        {showing ? (
          <SharedTooltipTrigger
            label="Change place"
            render={
              <button
                type="button"
                className="cursor-pointer truncate text-2xs text-info hover:underline"
                onClick={() => setChoosing(true)}
              >
                {showing.name}
              </button>
            }
          />
        ) : null}
      </header>
      {showing && openForecast ? (
        <div {...rowClick(openForecast)} className="cursor-pointer">
          <Report forecast={forecast} />
          {linkError ? <CardError>{linkError}</CardError> : null}
        </div>
      ) : (
        <PlaceSearch onPick={pick} onCancel={place ? () => setChoosing(false) : undefined} />
      )}
    </TodayCard>
  );
}

function Report({ forecast }: { forecast: ForecastRead }) {
  if (forecast.kind === "loading" || forecast.kind === "none") {
    return <p className="mt-2 text-muted-foreground">Loading…</p>;
  }
  if (forecast.kind === "error") return <CardError>{forecast.message}</CardError>;
  const { now, next } = forecast.forecast;
  const d = describeWeather(now.code, now.isDay);
  return (
    <>
      <div className="mt-2 flex items-center gap-3">
        <span aria-hidden className="text-4xl drop-shadow-md drop-shadow-warning/60">
          {d.icon}
        </span>
        <span className={`${NEON} text-6xl leading-none`}>{Math.round(now.temp)}°</span>
        <span className="text-sm tracking-wider text-info uppercase text-shadow-sm text-shadow-info/60">
          {d.label}
        </span>
      </div>
      <ol
        aria-label={`Next ${next.length} hours`}
        className="mt-3.5 mb-1.5 grid grid-cols-8 gap-0.5 text-center text-sm"
      >
        {next.map((h) => {
          const x = describeWeather(h.code, h.isDay);
          return (
            <li key={h.time} className="flex flex-col items-center gap-0.5">
              <span className="text-3xs whitespace-nowrap text-muted-foreground">
                {hourLabel(h.time)}
              </span>
              <SharedTooltipTrigger
                label={x.label}
                render={
                  <span role="img" aria-label={x.label}>
                    {x.icon}
                  </span>
                }
              />
              <span className="text-sm font-semibold text-warning tabular-nums text-shadow-xs text-shadow-guest/70">
                {Math.round(h.temp)}°
              </span>
            </li>
          );
        })}
      </ol>
    </>
  );
}

/** A town or ZIP code search; picking a result makes it the card's place. Escape cancels. */
function PlaceSearch({
  onPick,
  onCancel,
}: {
  onPick: (p: Place) => void;
  onCancel: (() => void) | undefined;
}) {
  const [name, setName] = useState("");
  const [results, setResults] = useState<Place[] | null>(null);
  const [error, setError] = useState("");

  const search = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    setError("");
    void searchPlaces(name).then((found) => {
      if (found.ok) setResults(found.value);
      else setError(found.error);
    });
  };

  return (
    <div className="mt-2.5">
      <form className="flex gap-1.5" onSubmit={search}>
        <Input
          autoFocus
          size="sm"
          aria-label="Town"
          placeholder="Town or ZIP code"
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") onCancel?.();
          }}
        />
        <Button type="submit" size="sm" variant="outline">
          Find
        </Button>
      </form>
      {results && results.length === 0 ? (
        <p className="mt-2 text-muted-foreground">No town by that name.</p>
      ) : null}
      {results && results.length > 0 ? (
        <ul className="mt-2">
          {results.map((p) => (
            <li key={placeKey(p)}>
              <button
                type="button"
                className="w-full cursor-pointer rounded-md px-1.5 py-1 text-left hover:bg-accent"
                onClick={() => onPick(p)}
              >
                {p.name} <span className="text-muted-foreground">{p.region}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {error ? <CardError>{error}</CardError> : null}
    </div>
  );
}
