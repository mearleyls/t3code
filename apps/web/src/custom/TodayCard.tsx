// oxlint-disable t3code/no-untranslated-copy -- private fork, English only
import { ChevronDownIcon, Maximize2Icon, Minimize2Icon } from "lucide-react";
import { type KeyboardEvent, type MouseEvent, type ReactNode, useState } from "react";

import { Button } from "~/components/ui/button";
import { Menu, MenuPopup, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "~/components/ui/menu";
import { RefreshIcon } from "~/components/ui/refresh-icon";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { Skeleton } from "~/components/ui/skeleton";
import { cn } from "~/lib/utils";

import { type Column, columnOf, withTaggedColumns } from "./board";
import type { Task } from "./tasks";
import { useOnRefreshAll } from "./today/refreshBus";
import { useTodayCollapse } from "./todayCollapse";

export interface TodayCardProps {
  /** The card's id in the Today layout; its collapse is remembered under it. */
  id: string;
  title: string;
  count?: number | undefined;
  /** A line under the title, such as where the data comes from. */
  note?: string | undefined;
  /** The title's action, such as opening the page the card lists; without it the title is plain text. */
  onOpen?: (() => void) | undefined;
  /** The tooltip on the title when it has an action. */
  openLabel?: string | undefined;
  /** Classes for the title, such as a larger size. */
  titleClassName?: string | undefined;
  /** Rereads the card's data. Gives the card a reload button, and Refresh all calls it too. */
  onReload?: (() => Promise<unknown>) | undefined;
  /** Whether the card has a collapse button; true by default. */
  collapsible?: boolean | undefined;
  /** Extra header buttons, shown before reload. */
  tools?: ReactNode;
  /** Controls between the note and the body, such as view tabs; they stay in view while the body scrolls. */
  tabs?: ReactNode;
  /**
   * `"none"` leaves out the header row, for a card that draws its own, such as the clock: the
   * title then only names the card to screen readers. Refresh all still calls `onReload`.
   */
  header?: "full" | "none" | undefined;
  className?: string | undefined;
  bodyClassName?: string | undefined;
  children: ReactNode;
}

/**
 * A Today card: a header (title, count, tools, reload, collapse), the note, any tabs, then the
 * body, which scrolls past 35rem as Jarwin's cards do. Collapsing is remembered by `id`; the reload icon spins
 * until `onReload` settles, whether from its button or from Refresh all.
 */
export function TodayCard({
  id,
  title,
  count,
  note,
  onOpen,
  openLabel = "Open",
  titleClassName,
  onReload,
  collapsible = true,
  tools,
  tabs,
  header = "full",
  className,
  bodyClassName,
  children,
}: TodayCardProps) {
  const storedCollapsed = useTodayCollapse((state) => state.collapsed.includes(id));
  const toggle = useTodayCollapse((state) => state.toggle);
  const [reloading, setReloading] = useState(false);
  const collapsed = collapsible && header === "full" && storedCollapsed;

  const reload = async () => {
    if (!onReload) return;
    setReloading(true);
    try {
      await onReload();
    } finally {
      setReloading(false);
    }
  };
  useOnRefreshAll(onReload ? reload : undefined);

  return (
    <section
      className={cn(
        "flex max-h-[35rem] min-w-0 flex-col overflow-hidden rounded-xl border border-border/60 bg-card/40 text-card-foreground shadow-xs/5",
        className,
      )}
    >
      <div
        aria-hidden
        className="h-px bg-linear-to-r from-primary/70 via-primary/20 to-transparent"
      />
      {header === "none" ? (
        <h2 className="sr-only">{title}</h2>
      ) : (
        <>
          <header className="flex items-center gap-2 pt-3 pr-3 pl-5">
            <h2 className="flex min-w-0 flex-1 items-baseline gap-2">
              {onOpen ? (
                <SharedTooltipTrigger
                  label={openLabel}
                  render={
                    <button
                      type="button"
                      className={cn(
                        "truncate text-xs font-semibold tracking-wider text-primary uppercase hover:underline",
                        titleClassName,
                      )}
                      onClick={onOpen}
                    >
                      {title}
                    </button>
                  }
                />
              ) : (
                <span
                  className={cn(
                    "truncate text-xs font-semibold tracking-wider text-primary uppercase",
                    titleClassName,
                  )}
                >
                  {title}
                </span>
              )}
              {count === undefined ? null : (
                <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
              )}
            </h2>
            {tools}
            {onReload ? (
              <SharedTooltipTrigger
                label="Reload"
                render={
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={`Reload ${title}`}
                    disabled={reloading}
                    onClick={() => void reload()}
                  >
                    <RefreshIcon refreshing={reloading} />
                  </Button>
                }
              />
            ) : null}
            {collapsible ? (
              <SharedTooltipTrigger
                label={collapsed ? "Expand" : "Collapse"}
                render={
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={`${collapsed ? "Expand" : "Collapse"} ${title}`}
                    aria-expanded={!collapsed}
                    onClick={() => toggle(id)}
                  >
                    {collapsed ? <Maximize2Icon aria-hidden /> : <Minimize2Icon aria-hidden />}
                  </Button>
                }
              />
            ) : null}
          </header>
          {note ? (
            <p className={cn("px-5 text-xs text-muted-foreground", collapsed ? "pb-4" : "pt-0.5")}>
              {note}
            </p>
          ) : collapsed ? (
            <div className="pb-3" />
          ) : null}
        </>
      )}
      {collapsed || !tabs ? null : <div className="px-5 pt-3">{tabs}</div>}
      {collapsed ? null : (
        <div
          className={cn(
            "min-h-0 flex-1 overflow-y-auto px-5 pt-3 pb-5 text-sm leading-relaxed",
            header === "none" && "pt-4",
            bodyClassName,
          )}
        >
          {children}
        </div>
      )}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="text-muted-foreground">{children}</p>;
}

export function CardError({
  className,
  children,
}: {
  className?: string | undefined;
  children: ReactNode;
}) {
  return <p className={cn("mt-3 text-xs text-destructive-foreground", className)}>{children}</p>;
}

/** A card body's placeholder while its first read runs. */
export function LoadingLines() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-4 w-1/2" />
    </div>
  );
}

/**
 * A failed read's or write's error, with a hint when Jarwin is not running. `xs` sets it in the
 * small text of a card's error lines rather than the body's.
 */
export function ReadError({
  message,
  unreachable,
  size = "sm",
  className,
}: {
  message: string;
  unreachable: boolean;
  size?: "sm" | "xs" | undefined;
  className?: string | undefined;
}) {
  return (
    <div data-size={size} className={cn("data-[size=xs]:text-xs", className)}>
      <p className="text-destructive-foreground">{message}</p>
      {unreachable ? (
        <p className="mt-1 text-muted-foreground">Start Jarwin, then refresh.</p>
      ) : null}
    </div>
  );
}

/** Elements inside a row that have their own action, so a click on them does not open the row. */
const CONTROLS =
  "button, a, input, textarea, select, label, [role=checkbox], [role=menuitemradio], [role=menu]";

/**
 * Props that make a whole row open `action` when clicked, except where the click landed on a
 * control inside it or in a menu it opened. The row stays a list item; its `RowText` is what
 * keyboard and screen-reader users reach.
 */
export function rowClick(action: () => void) {
  return {
    onClick: (event: MouseEvent<HTMLElement>) => {
      const target = event.target;
      if (!(target instanceof Element) || !event.currentTarget.contains(target)) return;
      if (!target.closest(CONTROLS)) action();
    },
  };
}

/**
 * A row's text as a link named by that text. Enter opens it; a click on it reaches the row's
 * `rowClick`, which opens it. Inline, so the text wraps around a floated column picker.
 */
export function RowText({ action, children }: { action: () => void; children: ReactNode }) {
  return (
    <span
      role="link"
      tabIndex={0}
      className="rounded-xs outline-none focus-visible:bg-accent focus-visible:underline focus-visible:decoration-ring"
      onKeyDown={(event: KeyboardEvent<HTMLElement>) => {
        if (event.key === "Enter") {
          event.preventDefault();
          action();
        }
      }}
    >
      {children}
    </span>
  );
}

/** A pill's tone: the colors Jarwin gives a done, an active and a waiting column or status. */
export type PillTone = "done" | "active" | "waiting" | "plain";

/**
 * A pill floated at the end of a row, naming `value`, that opens a menu of `options`; picking one
 * other than `value` passes it to `onPick`.
 */
export function PillMenu<V extends string>({
  hint,
  ariaLabel,
  tone,
  disabled,
  value,
  options,
  onPick,
}: {
  /** The tooltip on the pill. */
  hint: string;
  ariaLabel: string;
  tone: PillTone;
  disabled: boolean;
  value: V;
  options: ReadonlyArray<{ readonly value: V; readonly label: string }>;
  onPick: (value: V) => void;
}) {
  const current = options.find((option) => option.value === value);
  if (!current) return null;
  return (
    <Menu>
      <SharedTooltipTrigger
        label={hint}
        render={
          <MenuTrigger
            disabled={disabled}
            aria-label={ariaLabel}
            render={
              <button
                type="button"
                data-tone={tone}
                className="float-right mt-px ml-2 inline-flex h-5 cursor-pointer items-center gap-1 rounded-full border border-border/60 bg-muted/40 px-2 text-2xs font-medium text-muted-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:cursor-default disabled:opacity-50 data-[tone=active]:border-info/32 data-[tone=active]:bg-info/8 data-[tone=active]:text-info-foreground data-[tone=done]:border-success/32 data-[tone=done]:bg-success/8 data-[tone=done]:text-success-foreground data-[tone=waiting]:border-warning/32 data-[tone=waiting]:bg-warning/8 data-[tone=waiting]:text-warning-foreground [&_svg]:size-3"
              />
            }
          />
        }
      >
        {current.label}
        <ChevronDownIcon aria-hidden />
      </SharedTooltipTrigger>
      <MenuPopup align="start">
        <MenuRadioGroup
          value={value}
          onValueChange={(next) => {
            const picked = options.find((option) => option.value === next);
            if (picked && picked.value !== value) onPick(picked.value);
          }}
        >
          {options.map((option) => (
            <MenuRadioItem key={option.value} value={option.value} closeOnClick>
              {option.label}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuPopup>
    </Menu>
  );
}

/** The pill's tone for a column, as Jarwin's board colors them. */
function columnTone(column: Column): PillTone {
  if (column.done) return "done";
  if (column.slug === "doing" || column.slug === "in-progress") return "active";
  if (column.slug === "waiting" || column.slug === "on-hold") return "waiting";
  return "plain";
}

/**
 * A task's board column as a menu of the board's columns: picking another one moves the task
 * there, as dropping its card in that column on Jarwin's board does.
 */
export function ColumnPicker({
  task,
  columns,
  disabled,
  onPick,
}: {
  task: Task;
  columns: ReadonlyArray<Column>;
  disabled: boolean;
  onPick: (column: Column) => void;
}) {
  const all = withTaggedColumns(columns, [task]);
  const at = all.find((column) => column.slug === columnOf(task, all));
  if (!at) return null;
  return (
    <PillMenu
      hint={`Move ${task.id} to another column`}
      ariaLabel={`Column of ${task.id}`}
      tone={columnTone(at)}
      disabled={disabled}
      value={at.slug}
      options={all.map((column) => ({ value: column.slug, label: column.label }))}
      onPick={(slug) => {
        const column = all.find((entry) => entry.slug === slug);
        if (column) onPick(column);
      }}
    />
  );
}
