// oxlint-disable t3code/no-untranslated-copy -- private fork, English only
import { LayoutGridIcon, RefreshCwIcon } from "lucide-react";
import { type DragEvent, useEffect, useState } from "react";

import { Button } from "~/components/ui/button";
import {
  Menu,
  MenuCheckboxItem,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuPopup,
  MenuSeparator,
  MenuTrigger,
} from "~/components/ui/menu";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { SidebarInset } from "~/components/ui/sidebar";
import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "~/components/WorkspaceBreadcrumb";
import { WorkspacePageContainer } from "~/components/WorkspacePageContainer";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { isElectron } from "~/env";
import { cn } from "~/lib/utils";
import { workspaceAreaProps } from "~/lib/workspaceFocus";

import { shortDate } from "./dailyNote";
import { invokeJarwin } from "./jarwinBridge";
import { useDragAutoScroll } from "./today/autoscroll";
import { TODAY_CARDS, type TodayShared } from "./today/cards";
import {
  type Box,
  CARD_IDS,
  CARD_LABELS,
  type CardId,
  DEFAULT_ZONES,
  SKY_OWN_WIDTH,
  SKY_WIDTH,
  type Spot,
  type ZoneName,
  type Zones,
  hasSavedHidden,
  hiddenInSettings,
  isCardId,
  laneIndexAt,
  loadHidden,
  loadZones,
  mergeZones,
  moveCard,
  sameSpot,
  saveHidden,
  saveZones,
  setHidden,
  skySpotAt,
  skyStackWidth,
  withoutCards,
} from "./today/layout";
import { refreshAll } from "./today/refreshBus";
import { type DailyNoteState, useDailyNote } from "./useDailyNote";
import { useTaskBoard } from "./useTaskBoard";

function headerLabel(state: DailyNoteState): string | null {
  if (state.kind !== "ready") return null;
  const date = shortDate(state.note.date);
  return state.note.isToday
    ? `Today's daily note · ${date}`
    : `No note yet today · showing ${date}`;
}

function boxOf(el: Element): Box {
  const { left, right, top, bottom } = el.getBoundingClientRect();
  return { left, right, top, bottom };
}

/** The boxes of the cards directly inside a lane (a sky stack or a column), top to bottom. */
function cardBoxes(lane: Element): Box[] {
  return [...lane.querySelectorAll(":scope > [data-today-card]")].map(boxOf);
}

/** Where a drop at (`x`, `y`) lands in the sky element `sky`. */
function skySpot(sky: Element, x: number, y: number): Spot {
  const stacks = [...sky.querySelectorAll(":scope > [data-sky-stack]")];
  return skySpotAt(stacks.map(boxOf), x, y, (lane) => {
    const stack = stacks[lane];
    return stack ? laneIndexAt(cardBoxes(stack), y) : 0;
  });
}

/** A line showing where a dragged card will land, drawn by `data-drop` on its slot or stack. */
const DROP_LINE =
  "before:pointer-events-none before:absolute before:hidden before:rounded-full before:bg-primary after:pointer-events-none after:absolute after:hidden after:rounded-full after:bg-primary";

/**
 * The Today page, laid out as Jarwin's: a sky row of card stacks over four columns. A card moves
 * by dragging the strip along its top edge; the layout is kept in this browser's storage. The
 * Cards menu turns cards off and on, starting from the ones off in Jarwin's settings and kept
 * here once changed. Refresh all reloads every card.
 */
export function TodayPage() {
  const daily = useDailyNote();
  const taskBoard = useTaskBoard();
  const shared: TodayShared = { daily, taskBoard };
  const label = headerLabel(daily.state);

  const [all, setAll] = useState(() => loadZones(DEFAULT_ZONES));
  const [hidden, setHiddenCards] = useState(() => loadHidden());
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- until a choice is saved here, the hidden cards start from Jarwin's settings, which live in another app
  useEffect(() => {
    if (hasSavedHidden()) return;
    let cancelled = false;
    void invokeJarwin<unknown>("settings").then((result) => {
      if (cancelled || !result.ok || hasSavedHidden()) return;
      const fromJarwin = hiddenInSettings(result.value);
      setHiddenCards(fromJarwin);
      saveHidden(fromJarwin);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  /** What is on the page: the layout without the cards turned off. */
  const zones = withoutCards(all, hidden);
  const [dragging, setDragging] = useState<string | null>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  useDragAutoScroll(dragging !== null);

  const refresh = () => {
    setRefreshing(true);
    void refreshAll().finally(() => setRefreshing(false));
  };

  const keepZones = (next: Zones) => {
    setAll(next);
    saveZones(next);
  };

  const show = (id: CardId, visible: boolean) => {
    const next = setHidden(hidden, id, visible);
    setHiddenCards(next);
    saveHidden(next);
  };

  const end = () => {
    setDragging(null);
    setSpot(null);
  };

  const hover = (event: DragEvent<HTMLElement>, next: Spot) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    if (!sameSpot(spot, next)) setSpot(next);
  };

  const land = (event: DragEvent<HTMLElement>, at: Spot) => {
    event.preventDefault();
    // Moves happen on what is shown; turned-off cards go back to their default places.
    if (dragging) keepZones(mergeZones(moveCard(zones, dragging, at), DEFAULT_ZONES));
    end();
  };

  const leave = (zone: ZoneName) => (event: DragEvent<HTMLElement>) => {
    const to = event.relatedTarget;
    if (to instanceof Node && event.currentTarget.contains(to)) return;
    setSpot((current) => (current?.zone === zone ? null : current));
  };

  /** Whether the drop line goes above the card at `index` of a lane, or below it as the last. */
  const dropAt = (zone: ZoneName, lane: number, count: number, index: number) => {
    if (spot?.zone !== zone || spot.lane !== lane || spot.newStack) return undefined;
    if (spot.index === index) return "before";
    if (spot.index === count && index === count - 1) return "after";
    return undefined;
  };

  /** One movable card: the drag strip along its top, then the card. */
  const slot = (
    zone: ZoneName,
    lane: number,
    ids: ReadonlyArray<string>,
    id: string,
    index: number,
  ) => {
    if (!isCardId(id)) return null;
    const ownWidth = zone === "sky" && SKY_OWN_WIDTH.has(id);
    return (
      <div
        key={id}
        data-today-card={id}
        data-dragging={dragging === id ? "" : undefined}
        data-drop={dropAt(zone, lane, ids.length, index)}
        style={ownWidth ? { width: SKY_WIDTH[id], maxWidth: "100%" } : undefined}
        className={cn(
          "relative flex min-w-0 flex-col *:last:flex-1 data-dragging:opacity-40",
          DROP_LINE,
          "before:inset-x-0 before:-top-2.5 before:h-0.75 data-[drop=before]:before:block",
          "after:inset-x-0 after:-bottom-2.5 after:h-0.75 data-[drop=after]:after:block",
        )}
      >
        <SharedTooltipTrigger
          label={`Drag to move ${CARD_LABELS[id]}`}
          disabled={dragging !== null}
          render={
            // Pointer only, so hidden from assistive technology: no key moves a card.
            <div
              aria-hidden
              draggable
              className="absolute inset-x-0 top-0 z-10 h-2 cursor-grab rounded-t-xl hover:bg-primary/30 active:cursor-grabbing"
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", id);
                const card = event.currentTarget.parentElement;
                // A synthetic drag can leave the offsets unset, and setDragImage throws on a non-number.
                const { offsetX, offsetY } = event.nativeEvent;
                if (card) {
                  event.dataTransfer.setDragImage(
                    card,
                    Number.isFinite(offsetX) ? offsetX : 0,
                    Number.isFinite(offsetY) ? offsetY : 0,
                  );
                }
                setDragging(id);
              }}
              onDragEnd={end}
            />
          }
        />
        {TODAY_CARDS[id](shared)}
      </div>
    );
  };

  const lit = (zone: ZoneName) => (dragging !== null && spot?.zone === zone ? "" : undefined);
  const newStackAt = (lane: number) =>
    spot?.zone === "sky" && spot.newStack === true && spot.lane === lane;
  const hiddenCount = hidden.length;

  return (
    <SidebarInset
      {...workspaceAreaProps("today", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
        <WorkspacePageHeader electron={isElectron} className="border-b">
          <WorkspaceBreadcrumb ariaLabel="Today breadcrumb">
            <WorkspaceBreadcrumbItem current>
              <h1 className="truncate">Today</h1>
            </WorkspaceBreadcrumbItem>
          </WorkspaceBreadcrumb>
          <div className="min-w-0 flex-1" />
          {label ? (
            <span className="truncate text-xs text-muted-foreground tabular-nums">{label}</span>
          ) : null}
          <div className="flex items-center gap-1 [-webkit-app-region:no-drag]">
            <Menu>
              <SharedTooltipTrigger
                label="Turn cards off and on"
                render={
                  <MenuTrigger
                    render={<Button size="sm" variant="ghost" />}
                    aria-label="Cards on the Today page"
                  />
                }
              >
                <LayoutGridIcon aria-hidden />
                Cards
                {hiddenCount > 0 ? (
                  <span className="text-muted-foreground tabular-nums">{hiddenCount} off</span>
                ) : null}
              </SharedTooltipTrigger>
              <MenuPopup align="end" className="max-h-[min(32rem,var(--available-height))]">
                <MenuGroup>
                  <MenuGroupLabel>Cards on the page</MenuGroupLabel>
                  {CARD_IDS.map((id) => (
                    <MenuCheckboxItem
                      key={id}
                      checked={!hidden.includes(id)}
                      onCheckedChange={(checked) => show(id, checked)}
                    >
                      {CARD_LABELS[id]}
                    </MenuCheckboxItem>
                  ))}
                </MenuGroup>
                <MenuSeparator />
                <MenuItem onClick={() => keepZones(mergeZones(null, DEFAULT_ZONES))}>
                  Put every card back in its default place
                </MenuItem>
              </MenuPopup>
            </Menu>
            <SharedTooltipTrigger
              label="Refresh all cards"
              render={
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Refresh all cards"
                  disabled={refreshing}
                  onClick={refresh}
                >
                  <RefreshCwIcon aria-hidden className={cn(refreshing && "animate-spin")} />
                </Button>
              }
            />
          </div>
        </WorkspacePageHeader>
        <div
          data-autoscroll
          className="topbar-scroll-fade scrollbar-gutter-both flex min-h-0 flex-1 flex-col overflow-y-auto"
        >
          <WorkspacePageContainer
            width="expanded"
            className="@container/today group/today max-w-[120rem] flex-1 gap-4"
            data-dragging={dragging === null ? undefined : ""}
          >
            <div
              data-lit={lit("sky")}
              className="flex flex-wrap items-start gap-4 -m-2 rounded-2xl border-2 border-dashed border-transparent p-1.5 transition-colors group-data-dragging/today:min-h-20 data-lit:bg-primary/5 data-lit:border-primary/70"
              onDragOver={(event) => {
                if (dragging)
                  hover(event, skySpot(event.currentTarget, event.clientX, event.clientY));
              }}
              onDragLeave={leave("sky")}
              onDrop={(event) =>
                land(event, skySpot(event.currentTarget, event.clientX, event.clientY))
              }
            >
              {zones.sky.map((stack, lane) => {
                const width = skyStackWidth(stack);
                const isLast = lane === zones.sky.length - 1;
                return (
                  <div
                    // A stack keeps its key while its first card stays, so a card moving in or out
                    // of it does not remount the others.
                    key={stack[0]}
                    data-sky-stack={lane}
                    data-drop-left={newStackAt(lane) ? "" : undefined}
                    data-drop-right={isLast && newStackAt(lane + 1) ? "" : undefined}
                    // Grows and shrinks in proportion to its width, as Jarwin's sky does; below 70%
                    // of it the row wraps instead.
                    style={{ flex: `${width} 1 ${Math.round(width * 0.7)}px` }}
                    className={cn(
                      "relative flex min-w-0 flex-col gap-2.5",
                      DROP_LINE,
                      "before:inset-y-0 before:-left-2.5 before:w-0.75 data-drop-left:before:block",
                      "after:inset-y-0 after:-right-2.5 after:w-0.75 data-drop-right:after:block",
                    )}
                  >
                    {stack.map((id, index) => slot("sky", lane, stack, id, index))}
                  </div>
                );
              })}
            </div>
            <div
              data-lit={lit("columns")}
              className="grid flex-1 grid-cols-1 items-stretch gap-4 -m-2 rounded-2xl border-2 border-dashed border-transparent p-1.5 transition-colors data-lit:bg-primary/5 data-lit:border-primary/70 @2xl/today:grid-cols-2 @6xl/today:grid-cols-4"
            >
              {zones.columns.map((ids, lane) => (
                <div
                  // oxlint-disable-next-line react/no-array-index-key -- the four columns are fixed places, not items that move
                  key={lane}
                  data-column={lane}
                  className="flex min-w-0 flex-col gap-4 rounded-2xl group-data-dragging/today:min-h-20"
                  onDragOver={(event) => {
                    if (!dragging) return;
                    hover(event, {
                      zone: "columns",
                      lane,
                      index: laneIndexAt(cardBoxes(event.currentTarget), event.clientY),
                    });
                  }}
                  onDragLeave={leave("columns")}
                  onDrop={(event) =>
                    land(event, {
                      zone: "columns",
                      lane,
                      index: laneIndexAt(cardBoxes(event.currentTarget), event.clientY),
                    })
                  }
                >
                  {ids.map((id, index) => slot("columns", lane, ids, id, index))}
                  {spot?.zone === "columns" && spot.lane === lane && ids.length === 0 ? (
                    <div aria-hidden className="h-0.75 rounded-full bg-primary" />
                  ) : null}
                </div>
              ))}
            </div>
          </WorkspacePageContainer>
        </div>
      </div>
    </SidebarInset>
  );
}
