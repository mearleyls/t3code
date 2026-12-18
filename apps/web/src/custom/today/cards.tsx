// oxlint-disable-next-line t3code/no-low-value-comments -- the contract every card file follows
/**
 * Every Today card, by its layout id. The page (../TodayPage.tsx) places them by the layout in
 * ./layout.ts, which also names them for the Cards menu (CARD_LABELS) and sets the sky widths.
 *
 * How a card plugs in:
 * - A card is a component with no props that reads its own data. It renders `TodayCard` from
 *   ../TodayCard.tsx with `id` set to its layout id (the collapse state is kept under it), a
 *   `title`, and as needed `count`, `note` (the line under the title), `onOpen` + `openLabel`
 *   (the title's action), `tools` (extra header buttons), `tabs` (controls kept above the
 *   scrolling body), `collapsible={false}`, or `header="none"` for a card that draws its own
 *   header, such as the clock.
 * - Data comes from Jarwin's bridge: `invokeJarwin<T>(command, args)` in ../jarwinBridge.ts gives
 *   `{ ok: true, value }` or `{ ok: false, unreachable, error }`. For polling, pass a module-level
 *   read function to `usePolled(read, initial, everyMs)` in ../usePolled.ts; it returns
 *   `{ value, reload }`.
 * - Refresh all: give `TodayCard` an `onReload` that returns a promise, and the page's Refresh
 *   all button calls it along with the card's own reload button (./refreshBus.ts). A card that
 *   does not use `TodayCard`'s reload joins with `useOnRefreshAll(reload)`.
 * - Links: `openExternal(url)` from ./openExternal.ts opens an http(s) link in the browser and
 *   resolves to `{ ok: true }` or `{ ok: false, error }`; `openIn(url, onError)` there passes a
 *   failure's message on for the card to show. Use https web links (a Slack permalink, not
 *   `slack://`). Obsidian notes open with `openNote` from ../vault.ts.
 * - A read's state is `Loaded<T>` from ./loaded.ts (`LOADING`, `loadedFrom(result)`).
 * - `Empty` and `CardError` from ../TodayCard.tsx are the card's empty line and error line;
 *   `LoadingLines` and `ReadError` are the body while the first read runs and when a read
 *   fails. The page draws an 8px drag strip over the top edge of every card, so keep controls
 *   below it.
 * - Sky cards are sized by SKY_WIDTH in ./layout.ts; the body scrolls past 35rem.
 * - A new card id goes in CARD_LABELS and DEFAULT_ZONES in ./layout.ts and in TODAY_CARDS here.
 */
import type { ReactNode } from "react";

import { type DailyNoteShared, LogCard, PrioritiesCard, QuickWinsCard } from "./dailyNoteCards";
import { MailCard, SlackCard } from "./inboxCards";
import type { CardId } from "./layout";
import { ColimaCard, MemoryCard, SpotifyCard, SystemCard } from "./machineCards";
import { PersonalTasksCard, ScratchpadCard } from "./noteCards";
import { ClockCard, ScheduleCard, WeatherCard } from "./skyCards";
import { AuthoredPullsCard, ReviewQueueCard, JiraCard } from "./workCards";

/** What the page reads once and passes to the cards that share it. */
export type TodayShared = DailyNoteShared;

export const TODAY_CARDS: Record<CardId, (shared: TodayShared) => ReactNode> = {
  schedule: () => <ScheduleCard />,
  clock: () => <ClockCard />,
  weather: () => <WeatherCard />,
  spotify: () => <SpotifyCard />,
  system: () => <SystemCard />,
  colima: () => <ColimaCard />,
  memory: () => <MemoryCard />,
  authored: () => <AuthoredPullsCard />,
  "review-queue": () => <ReviewQueueCard />,
  jira: () => <JiraCard />,
  mail: () => <MailCard />,
  slack: () => <SlackCard />,
  scratchpad: () => <ScratchpadCard />,
  "personal-tasks": () => <PersonalTasksCard />,
  priorities: (shared) => <PrioritiesCard shared={shared} />,
  "quick-wins": (shared) => <QuickWinsCard shared={shared} />,
  log: (shared) => <LogCard shared={shared} />,
};
