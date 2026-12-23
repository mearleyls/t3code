import { invokeJarwin } from "../../jarwinBridge";
import { type Loaded, loadedFrom } from "../loaded";

/** One `system_stats` sample. Percentages are 0 to 100; sizes are bytes. */
export interface Stats {
  readonly cpu: number;
  readonly cores: ReadonlyArray<number>;
  readonly memoryUsed: number;
  readonly memoryTotal: number;
  readonly swapUsed: number;
  readonly swapTotal: number;
}

/** CPU and memory percentages over the recent samples, oldest first. */
export interface History {
  readonly cpu: ReadonlyArray<number>;
  readonly memory: ReadonlyArray<number>;
}

export interface SystemReading {
  readonly stats: Stats;
  readonly history: History;
}

export const SAMPLE_MS = 2000;
/** Two minutes of samples. */
export const HISTORY = 60;

/** `history` with `value` added, keeping the newest `max`. */
export function pushSample(history: ReadonlyArray<number>, value: number, max = HISTORY): number[] {
  return [...history, value].slice(-max);
}

/** "18.2 GB" from bytes, in the gigabytes Activity Monitor uses (1024³). */
export function gb(bytes: number): string {
  return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
}

export function percent(part: number, whole: number): number {
  return whole > 0 ? (part / whole) * 100 : 0;
}

export function addSample(history: History, stats: Stats): History {
  return {
    cpu: pushSample(history.cpu, stats.cpu),
    memory: pushSample(history.memory, percent(stats.memoryUsed, stats.memoryTotal)),
  };
}

/** Each core's number, from 1, and its load. */
export function numberedCores(
  cores: ReadonlyArray<number>,
): Array<{ readonly number: number; readonly load: number }> {
  return cores.map((load, index) => ({ number: index + 1, load }));
}

export const SPARK_WIDTH = 100;
export const SPARK_HEIGHT = 32;

/**
 * A sparkline's points for percentages `values`, oldest first, in a SPARK_WIDTH by SPARK_HEIGHT
 * box whose full width is `slots` samples: the newest sits at the right edge, and each value is
 * clamped to 0 to 100. `null` until there are two samples to join.
 */
export function sparkPoints(
  values: ReadonlyArray<number>,
  slots: number,
): { readonly line: string; readonly area: string } | null {
  if (values.length < 2) return null;
  const step = SPARK_WIDTH / (slots - 1);
  const x0 = SPARK_WIDTH - (values.length - 1) * step;
  const points = values.map((value, index) => {
    const y = SPARK_HEIGHT - (Math.min(100, Math.max(0, value)) / 100) * SPARK_HEIGHT;
    return `${(x0 + index * step).toFixed(2)},${y.toFixed(2)}`;
  });
  const line = points.join(" ");
  return { line, area: `${x0.toFixed(2)},${SPARK_HEIGHT} ${line} ${SPARK_WIDTH},${SPARK_HEIGHT}` };
}

/** Kept here rather than in the card, so moving the card on the page keeps its two minutes. */
let history: History = { cpu: [], memory: [] };

/** Reads a sample and adds it to the history the sparklines draw. */
export async function readSystem(): Promise<Loaded<SystemReading>> {
  const result = await invokeJarwin<Stats>("system_stats");
  if (!result.ok) return loadedFrom(result);
  history = addSample(history, result.value);
  return { kind: "ready", data: { stats: result.value, history } };
}
