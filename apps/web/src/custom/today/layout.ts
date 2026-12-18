/**
 * The Today page layout, kept in this browser's storage. Two zones:
 * - `sky`: one row across the top, made of stacks laid side by side; each stack
 *   is a top-to-bottom list of card ids (Spotify over CPU & memory is one stack).
 * - `columns`: the four columns below it, each a top-to-bottom list of card ids.
 */

/** Every card the Today page can show, by the name the user sees in the Cards menu. */
export const CARD_LABELS = {
  weather: "Weather",
  colima: "Colima",
  spotify: "Spotify",
  system: "CPU & memory",
  schedule: "Schedule",
  clock: "Clock",
  priorities: "Top 3 priorities",
  "personal-tasks": "Personal tasks",
  scratchpad: "Scratchpad",
  memory: "Memory hogs",
  "review-queue": "Review queue",
  mail: "Email",
  slack: "Slack",
  authored: "Authored by me",
  jira: "Tickets assigned to me",
  "quick-wins": "Quick wins & Slack asks",
  log: "Log",
} as const;

export type CardId = keyof typeof CARD_LABELS;

export const CARD_IDS = Object.keys(CARD_LABELS) as ReadonlyArray<CardId>;

export function isCardId(id: string): id is CardId {
  return Object.hasOwn(CARD_LABELS, id);
}

export type Zones = { sky: string[][]; columns: string[][] };

export type ZoneName = keyof Zones;

/**
 * Where a dragged card lands. `lane` is a sky stack or a column; `index` is the place
 * it takes in that lane, counted before the card is taken out. A sky drop with
 * `newStack` starts a stack of its own at position `lane` instead.
 */
export type Spot = { zone: ZoneName; lane: number; index: number; newStack?: boolean };

export const DEFAULT_ZONES: Zones = {
  sky: [["weather", "colima"], ["spotify", "system"], ["schedule"], ["clock"]],
  columns: [
    ["priorities", "personal-tasks", "scratchpad", "memory"],
    ["review-queue", "mail", "slack"],
    ["authored", "jira"],
    ["quick-wins", "log"],
  ],
};

/** Each card's width in the sky, in px. A stack takes its widest card's; all of them shrink to fit the row. */
export const SKY_WIDTH: Readonly<Record<string, number>> = {
  weather: 320,
  colima: 168,
  spotify: 382,
  system: 382,
  schedule: 330,
  clock: 312,
};

/** Cards that keep their own width inside a wider sky stack rather than filling it. */
export const SKY_OWN_WIDTH: ReadonlySet<string> = new Set(["colima"]);

const SKY_DEFAULT_WIDTH = 320;

/** A sky stack's width in px: its widest card's. */
export function skyStackWidth(stack: ReadonlyArray<string>): number {
  return Math.max(...stack.map((id) => SKY_WIDTH[id] ?? SKY_DEFAULT_WIDTH));
}

/** A card's or a sky stack's place on screen, in px from the window's top left. */
export type Box = {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
};

/** The index a drop at `y` takes in a vertical lane: before the first card whose middle is below it. */
export function laneIndexAt(cards: ReadonlyArray<Box>, y: number): number {
  const index = cards.findIndex((box) => y < (box.top + box.bottom) / 2);
  return index < 0 ? cards.length : index;
}

/** The share of a sky stack's width, at each side, where a drop starts a new stack instead of joining it. */
export const NEW_STACK_EDGE = 0.25;

/**
 * Where a drop at (`x`, `y`) lands in the sky, given its stacks' boxes in order: beside a stack
 * (a new stack there) or inside one, at `indexIn(lane)`. The sky wraps onto more rows when the
 * page is narrow, so only the row under the pointer counts: the last row starting at or above
 * `y`, or the first row when the pointer is above them all.
 */
export function skySpotAt(
  stacks: ReadonlyArray<Box>,
  x: number,
  y: number,
  indexIn: (lane: number) => number,
): Spot {
  const tops = stacks.map((box) => box.top);
  const reached = tops.filter((top) => top <= y);
  const rowTop = reached.length > 0 ? Math.max(...reached) : Math.min(...tops);
  const row = stacks.flatMap((box, lane) =>
    Math.abs(box.top - rowTop) < 1 ? [{ box, lane }] : [],
  );
  for (const { box, lane } of row) {
    if (x < box.left || x > box.right) continue;
    const edge = (box.right - box.left) * NEW_STACK_EDGE;
    if (x < box.left + edge) return { zone: "sky", lane, index: 0, newStack: true };
    if (x > box.right - edge) return { zone: "sky", lane: lane + 1, index: 0, newStack: true };
    return { zone: "sky", lane, index: indexIn(lane) };
  }
  // In a gap or past the row's ends: a new stack before the first one that starts to the right.
  const after = row.find(({ box }) => x < box.left);
  const lane = after ? after.lane : (row.at(-1)?.lane ?? -1) + 1;
  return { zone: "sky", lane, index: 0, newStack: true };
}

export function sameSpot(a: Spot | null, b: Spot): boolean {
  return (
    a !== null &&
    a.zone === b.zone &&
    a.lane === b.lane &&
    a.index === b.index &&
    Boolean(a.newStack) === Boolean(b.newStack)
  );
}

/** Versioned: a new default layout starts fresh rather than merging into the old saved one. */
export const ZONES_KEY = "custom-today-zones-v1";
export const HIDDEN_KEY = "custom-today-hidden-v1";

/** The part of `localStorage` the layout uses, so tests can pass their own. */
export type LayoutStorage = Pick<Storage, "getItem" | "setItem">;

function browserStorage(): LayoutStorage | null {
  return typeof localStorage === "undefined" ? null : localStorage;
}

const clone = (z: Zones): Zones => ({
  sky: z.sky.map((s) => [...s]),
  columns: z.columns.map((c) => [...c]),
});

/**
 * The saved layout made safe for the current cards: as many columns as the defaults,
 * no empty sky stacks, unknown and repeated ids dropped, and any card it lacks put back
 * where the defaults have it (its own new stack, for a sky card). Anything that is not
 * a layout gives the defaults.
 */
export function mergeZones(saved: unknown, defaults: Zones): Zones {
  const s = saved as Partial<Zones> | null;
  if (!s || typeof s !== "object" || !Array.isArray(s.sky) || !Array.isArray(s.columns)) {
    return clone(defaults);
  }
  const savedColumns: unknown[] = s.columns;
  const known = new Set([...defaults.sky.flat(), ...defaults.columns.flat()]);
  const seen = new Set<string>();
  const keep = (lane: unknown): string[] =>
    (Array.isArray(lane) ? lane : []).filter((id: unknown): id is string => {
      if (typeof id !== "string" || !known.has(id) || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  const out: Zones = {
    sky: s.sky.map(keep).filter((stack) => stack.length > 0),
    columns: defaults.columns.map((_, i) => keep(savedColumns[i])),
  };
  // Cards in columns beyond the current count count as missing.
  for (const stack of defaults.sky) for (const id of stack) if (!seen.has(id)) out.sky.push([id]);
  defaults.columns.forEach((col, i) => {
    for (const id of col) if (!seen.has(id)) out.columns[i]!.push(id);
  });
  return out;
}

/** Where `id` sits now, or null. */
export function find(z: Zones, id: string): { zone: ZoneName; lane: number; index: number } | null {
  for (const zone of ["sky", "columns"] as const) {
    const lane = z[zone].findIndex((l) => l.includes(id));
    if (lane >= 0) return { zone, lane, index: z[zone][lane]!.indexOf(id) };
  }
  return null;
}

/** Moves `id` to `spot`. A sky stack left empty by the move is removed. */
export function moveCard(z: Zones, id: string, spot: Spot): Zones {
  const from = find(z, id);
  const lanes = z[spot.zone];
  if (!from) return clone(z);
  const badSpot = spot.newStack
    ? spot.zone !== "sky" || spot.lane < 0 || spot.lane > lanes.length
    : !lanes[spot.lane];
  if (badSpot) return clone(z);

  const next = clone(z);
  next[from.zone][from.lane]!.splice(from.index, 1);
  let { lane, index } = spot;
  const sameLane = from.zone === spot.zone && from.lane === spot.lane && !spot.newStack;
  if (sameLane && from.index < index) index -= 1;

  const emptied = from.zone === "sky" && next.sky[from.lane]!.length === 0;
  if (emptied) {
    // Dropping a lone card back into its own stack changes nothing.
    if (sameLane) return clone(z);
    next.sky.splice(from.lane, 1);
    if (spot.zone === "sky" && lane > from.lane) lane -= 1;
  }

  if (spot.newStack) next.sky.splice(lane, 0, [id]);
  else {
    const target = next[spot.zone][lane]!;
    target.splice(Math.max(0, Math.min(index, target.length)), 0, id);
  }
  return next;
}

/** The layout with `hidden` cards taken out, and any sky stack they leave empty removed. */
export function withoutCards(z: Zones, hidden: ReadonlyArray<string>): Zones {
  if (!hidden.length) return z;
  const drop = (lane: string[]) => lane.filter((id) => !hidden.includes(id));
  return { sky: z.sky.map(drop).filter((s) => s.length > 0), columns: z.columns.map(drop) };
}

export function loadZones(defaults: Zones, storage = browserStorage()): Zones {
  try {
    const raw = storage?.getItem(ZONES_KEY);
    return mergeZones(raw ? JSON.parse(raw) : null, defaults);
  } catch {
    return clone(defaults);
  }
}

export function saveZones(z: Zones, storage = browserStorage()): void {
  try {
    storage?.setItem(ZONES_KEY, JSON.stringify(z));
  } catch {
    // Storage can be unavailable; the layout then lasts until the window closes.
  }
}

/** The hidden card ids from storage: only known ids, each once; anything else reads as none. */
export function readHidden(saved: unknown): CardId[] {
  if (!Array.isArray(saved)) return [];
  const known = new Set<string>(CARD_IDS);
  return [...new Set(saved)].filter((id): id is CardId => typeof id === "string" && known.has(id));
}

/** `hidden` with `id` turned off when `show` is false, or back on when it is true. */
export function setHidden(hidden: ReadonlyArray<CardId>, id: CardId, show: boolean): CardId[] {
  const rest = hidden.filter((entry) => entry !== id);
  return show ? rest : [...rest, id];
}

/** Whether a hidden-card choice has been saved in this browser yet. */
export function hasSavedHidden(storage = browserStorage()): boolean {
  try {
    return storage?.getItem(HIDDEN_KEY) != null;
  } catch {
    return false;
  }
}

/** The cards turned off on Jarwin's settings page, from its settings object. */
export function hiddenInSettings(settings: unknown): CardId[] {
  return readHidden(
    typeof settings === "object" && settings !== null
      ? (settings as { hiddenCards?: unknown }).hiddenCards
      : undefined,
  );
}

export function loadHidden(storage = browserStorage()): CardId[] {
  try {
    const raw = storage?.getItem(HIDDEN_KEY);
    return readHidden(raw ? JSON.parse(raw) : null);
  } catch {
    return [];
  }
}

export function saveHidden(hidden: ReadonlyArray<CardId>, storage = browserStorage()): void {
  try {
    storage?.setItem(HIDDEN_KEY, JSON.stringify(hidden));
  } catch {
    // Storage can be unavailable; the choice then lasts until the window closes.
  }
}
