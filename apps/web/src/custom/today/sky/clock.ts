import { invokeJarwin } from "../../jarwinBridge";

/** The clock part of Jarwin's settings. */
export interface ClockOptions {
  /** An IANA zone such as `America/New_York`; unset is this Mac's zone. */
  readonly timeZone?: string | undefined;
  /** 24-hour time; unset is 12-hour. */
  readonly hour24?: boolean | undefined;
}

/** How often the clock rereads Jarwin's settings, which change only on its settings page. */
export const CLOCK_SETTINGS_POLL_MS = 5 * 60 * 1000;

/** The hour and minute of `d` in `timeZone` (this Mac's zone when unset or unknown). */
function hourMinute(d: Date, timeZone: string | undefined): [number, number] {
  if (!timeZone) return [d.getHours(), d.getMinutes()];
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour: "numeric",
      minute: "numeric",
      hourCycle: "h23",
    }).formatToParts(d);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    return [get("hour") % 24, get("minute")];
  } catch {
    return [d.getHours(), d.getMinutes()];
  }
}

/** The zone's short name for `d`, such as "PST" or "GMT+1". */
export function zoneLabel(d: Date, timeZone: string): string {
  try {
    return (
      new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" })
        .formatToParts(d)
        .find((p) => p.type === "timeZoneName")?.value ?? timeZone
    );
  } catch {
    return timeZone;
  }
}

/** "9:41" and "AM" on a 12-hour clock; "21:41" and no meridiem on a 24-hour one. */
export function clockParts(
  d: Date,
  opts: ClockOptions = {},
): { time: string; meridiem?: "AM" | "PM" } {
  const [h, m] = hourMinute(d, opts.timeZone);
  const mm = String(m).padStart(2, "0");
  if (opts.hour24) return { time: `${String(h).padStart(2, "0")}:${mm}` };
  return { time: `${h % 12 || 12}:${mm}`, meridiem: h < 12 ? "AM" : "PM" };
}

/** The milliseconds from `d` to just past the next minute boundary. */
export function untilNextMinute(d: Date): number {
  return 60_000 - (d.getSeconds() * 1000 + d.getMilliseconds()) + 50;
}

/** The clock options in Jarwin's settings object; anything of the wrong type is left unset. */
export function clockOptions(settings: unknown): ClockOptions {
  const clock =
    typeof settings === "object" && settings !== null
      ? (settings as { clock?: unknown }).clock
      : undefined;
  if (typeof clock !== "object" || clock === null) return {};
  const { timeZone, hour24 } = clock as { timeZone?: unknown; hour24?: unknown };
  return {
    ...(typeof timeZone === "string" && timeZone.trim() !== "" ? { timeZone } : {}),
    ...(typeof hour24 === "boolean" ? { hour24 } : {}),
  };
}

/**
 * Reads the clock options from Jarwin's settings. When they cannot be read the clock shows this
 * Mac's zone on a 12-hour face, without an error, as Jarwin's own clock does.
 */
export async function readClockOptions(): Promise<ClockOptions> {
  const result = await invokeJarwin<unknown>("settings");
  return result.ok ? clockOptions(result.value) : {};
}
