// oxlint-disable t3code/no-untranslated-copy -- private fork, English only
import {
  PauseIcon,
  PlayIcon,
  RotateCwIcon,
  SkipBackIcon,
  SkipForwardIcon,
  SquareIcon,
  Trash2Icon,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";

import { CardError, Empty, ReadError, TodayCard, rowClick } from "../TodayCard";
import { usePolled } from "../usePolled";
import {
  type ColimaAction,
  DISK_WARN,
  colimaWarnings,
  needsConfirm,
  readColima,
  runColima,
} from "./machine/colima";
import { LOADING, type Loaded } from "./loaded";
import {
  type Hog,
  barPercent,
  forceQuitApp,
  hogDetail,
  quitApp,
  readHogs,
  size,
} from "./machine/memory";
import {
  type SpotifyAction,
  controlSpotify,
  mmss,
  progressPercent,
  readPlayer,
} from "./machine/spotify";
import {
  HISTORY,
  SAMPLE_MS,
  SPARK_HEIGHT,
  SPARK_WIDTH,
  gb,
  numberedCores,
  percent,
  readSystem,
  sparkPoints,
} from "./machine/system";
import { openApp } from "./machine/run";

const SPOTIFY_POLL_MS = 3000;
const COLIMA_POLL_MS = 30_000;
const HOGS_POLL_MS = 10_000;
/** An app that was asked to quit can take a moment to go, so the list is reread after this. */
const QUIT_SETTLE_MS = 1500;

/** A card's loading line, or the bridge's error with a hint when Jarwin is not running. */
function LoadState({ state }: { state: Loaded<unknown> }) {
  if (state.kind === "loading") return <Empty>Loading…</Empty>;
  if (state.kind === "ready") return null;
  return <ReadError size="xs" message={state.message} unreachable={state.unreachable} />;
}

function ErrorLine({ children }: { children: ReactNode }) {
  return <CardError className="mt-0">{children}</CardError>;
}

/** A card's own heading that opens an app: the card's whole body opens it too, by `rowClick`. */
function AppLabel({ label, hint, onOpen }: { label: string; hint: string; onOpen: () => void }) {
  return (
    <SharedTooltipTrigger
      label={hint}
      render={
        <button
          type="button"
          className="text-xs font-semibold tracking-wider text-primary uppercase hover:underline"
          onClick={onOpen}
        >
          {label}
        </button>
      }
    />
  );
}

/** A thin bar filled to `percent`, warning-colored when `warn`. */
function Bar({ percent: filled, warn = false }: { percent: number; warn?: boolean }) {
  return (
    <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted-foreground/25">
      <div
        data-warn={warn}
        className="h-full bg-primary data-[warn=true]:bg-warning"
        style={{ width: `${Math.min(100, filled)}%` }}
      />
    </div>
  );
}

function IconButton({
  label,
  variant = "ghost",
  disabled,
  onClick,
  children,
}: {
  label: string;
  variant?: "ghost" | "secondary" | "outline";
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <SharedTooltipTrigger
      label={label}
      render={
        <Button
          size="icon-sm-pill"
          variant={variant}
          aria-label={label}
          disabled={disabled}
          onClick={onClick}
        >
          {children}
        </Button>
      }
    />
  );
}

/** A compact player: label, song and artist on the left, controls on the right, progress below. */
export function SpotifyCard() {
  const { value, reload } = usePolled(readPlayer, LOADING, SPOTIFY_POLL_MS);
  const [error, setError] = useState("");

  const send = (action: SpotifyAction) => {
    setError("");
    void controlSpotify(action).then((failure) => {
      if (failure) setError(failure);
      return reload();
    });
  };
  const open = () => {
    void openApp("Spotify").then((failure) => {
      if (failure) setError(failure);
    });
  };

  const player = value.kind === "ready" ? value.data : null;
  const track = player?.kind === "track" ? player.track : null;
  const playing = track?.state === "playing";

  return (
    <TodayCard id="spotify" title="Spotify" header="none" onReload={reload} bodyClassName="p-0">
      <div {...rowClick(open)} className="flex cursor-pointer flex-col gap-1.5 px-4 pt-3 pb-3">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <AppLabel label="Spotify" hint="Switch to Spotify" onOpen={open} />
            <LoadState state={value} />
            {player?.kind === "closed" ? <Empty>Spotify isn't open.</Empty> : null}
            {player?.kind === "stopped" ? <Empty>Nothing playing.</Empty> : null}
            {track ? (
              <>
                <div className="truncate text-base font-semibold text-foreground">{track.name}</div>
                <div className="truncate text-muted-foreground">{track.artist}</div>
              </>
            ) : null}
          </div>
          {player && player.kind !== "closed" ? (
            <div className="flex shrink-0 gap-1">
              <IconButton label="Previous track" onClick={() => send("prev")}>
                <SkipBackIcon aria-hidden />
              </IconButton>
              <IconButton
                label={playing ? "Pause" : "Play"}
                variant="secondary"
                onClick={() => send("toggle")}
              >
                {playing ? <PauseIcon aria-hidden /> : <PlayIcon aria-hidden />}
              </IconButton>
              <IconButton label="Next track" onClick={() => send("next")}>
                <SkipForwardIcon aria-hidden />
              </IconButton>
            </div>
          ) : null}
        </div>
        {track ? (
          <div
            role="progressbar"
            aria-label="Track progress"
            aria-valuemin={0}
            aria-valuemax={Math.round(track.duration)}
            aria-valuenow={Math.round(Math.min(track.position, track.duration))}
            aria-valuetext={`${mmss(track.position)} of ${mmss(track.duration)}`}
            className="flex items-center gap-2 text-2xs text-muted-foreground tabular-nums"
          >
            <span>{mmss(track.position)}</span>
            <Bar percent={progressPercent(track)} />
            <span>{mmss(track.duration)}</span>
          </div>
        ) : null}
        {error ? <ErrorLine>{error}</ErrorLine> : null}
      </div>
    </TodayCard>
  );
}

/** Recent percentages as a filled line, oldest on the left; the full width is `slots` samples. */
function Sparkline({
  values,
  slots,
  tone,
  label,
}: {
  values: ReadonlyArray<number>;
  slots: number;
  tone: "cpu" | "memory";
  label: string;
}) {
  const points = sparkPoints(values, slots);
  return (
    <svg
      data-tone={tone}
      className="mt-2.5 block h-8 w-full border-b border-muted-foreground/25 data-[tone=cpu]:text-info data-[tone=memory]:text-primary"
      viewBox={`0 0 ${SPARK_WIDTH} ${SPARK_HEIGHT}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
    >
      {points ? (
        <>
          <polygon points={points.area} fill="currentColor" fillOpacity={0.18} />
          <polyline
            points={points.line}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
          />
        </>
      ) : null}
    </svg>
  );
}

/** One half of the system card; a click anywhere on it opens Activity Monitor. */
function SystemPart({
  title,
  value,
  detail,
  onOpen,
  children,
}: {
  title: string;
  value: string;
  detail: ReactNode;
  onOpen: () => void;
  children: ReactNode;
}) {
  return (
    <div
      role="group"
      aria-label={title}
      {...rowClick(onOpen)}
      className="flex min-w-0 flex-1 cursor-pointer flex-col rounded-md p-1.5 hover:bg-accent/40"
    >
      <div className="mb-2">
        <AppLabel label={title} hint="Open Activity Monitor" onOpen={onOpen} />
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="text-3xl leading-none text-foreground tabular-nums">{value}</div>
        <div className="text-right text-xs leading-snug text-muted-foreground">{detail}</div>
      </div>
      {children}
    </div>
  );
}

/** CPU and memory side by side from one sample, each with its last two minutes. */
export function SystemCard() {
  const { value, reload } = usePolled(readSystem, LOADING, SAMPLE_MS);
  const [error, setError] = useState("");
  const open = () => {
    void openApp("Activity Monitor").then((failure) => {
      if (failure) setError(failure);
    });
  };

  if (value.kind !== "ready") {
    return (
      <TodayCard id="system" title="CPU · Memory" header="none" onReload={reload}>
        <div className="mb-2 text-xs font-semibold tracking-wider text-primary uppercase">
          CPU · Memory
        </div>
        <LoadState state={value} />
      </TodayCard>
    );
  }

  const { stats, history } = value.data;
  return (
    <TodayCard
      id="system"
      title="CPU · Memory"
      header="none"
      onReload={reload}
      bodyClassName="px-3 pt-3 pb-3"
    >
      <div className="flex gap-4">
        <SystemPart
          title="CPU"
          value={`${Math.round(stats.cpu)}%`}
          detail={`${stats.cores.length} cores`}
          onOpen={open}
        >
          <Sparkline
            values={history.cpu}
            slots={HISTORY}
            tone="cpu"
            label="CPU over the last two minutes"
          />
          <div role="group" aria-label="Each core" className="mt-2.5 flex h-6 gap-0.5">
            {numberedCores(stats.cores).map((core) => (
              <SharedTooltipTrigger
                key={core.number}
                label={`Core ${core.number}: ${Math.round(core.load)}%`}
                render={
                  <div className="flex flex-1 items-end overflow-hidden rounded-xs bg-muted-foreground/15">
                    <div
                      className="w-full bg-info"
                      style={{ height: `${Math.min(100, core.load)}%` }}
                    />
                  </div>
                }
              />
            ))}
          </div>
        </SystemPart>
        <SystemPart
          title="Memory"
          value={`${Math.round(percent(stats.memoryUsed, stats.memoryTotal))}%`}
          detail={
            <>
              {gb(stats.memoryUsed)}
              <br />
              of {gb(stats.memoryTotal)}
            </>
          }
          onOpen={open}
        >
          <Sparkline
            values={history.memory}
            slots={HISTORY}
            tone="memory"
            label="Memory over the last two minutes"
          />
          <div className="mt-2 text-xs text-muted-foreground">
            Swap {gb(stats.swapUsed)}
            {stats.swapTotal > 0 ? ` of ${gb(stats.swapTotal)}` : ""}
          </div>
        </SystemPart>
      </div>
      {error ? (
        <div className="mt-2">
          <ErrorLine>{error}</ErrorLine>
        </div>
      ) : null}
    </TodayCard>
  );
}

const COLIMA_BUSY: Record<ColimaAction, string> = {
  start: "Starting…",
  stop: "Stopping…",
  restart: "Restarting…",
  purge: "Purging…",
};

function ColimaMeter({
  label,
  hint,
  value,
  detail,
  filled,
  warn,
}: {
  label: string;
  hint: string;
  value: string;
  detail: string;
  filled: number;
  warn: boolean;
}) {
  return (
    <SharedTooltipTrigger
      label={hint}
      render={
        <div className="flex flex-col gap-1">
          <div className="flex justify-between gap-2.5 text-xs whitespace-nowrap text-foreground">
            <span>{label}</span>
            <span>
              {value} <span className="text-muted-foreground">{detail}</span>
            </span>
          </div>
          <div className="flex">
            <Bar percent={filled} warn={warn} />
          </div>
        </div>
      }
    />
  );
}

/** Colima's memory and size on the Mac, with buttons that start, restart, stop or purge it. */
export function ColimaCard() {
  const { value, reload } = usePolled(readColima, LOADING, COLIMA_POLL_MS);
  const [busy, setBusy] = useState<ColimaAction | null>(null);
  const [confirm, setConfirm] = useState<ColimaAction | null>(null);
  const [error, setError] = useState("");

  const run = (action: ColimaAction) => {
    setConfirm(null);
    setError("");
    setBusy(action);
    void runColima(action)
      .then((failure) => {
        if (failure) setError(failure);
      })
      .finally(() => {
        setBusy(null);
        void reload();
      });
  };
  const press = (action: ColimaAction) => (needsConfirm(action) ? setConfirm(action) : run(action));

  const status = value.kind === "ready" ? value.data : null;
  const warn = status ? colimaWarnings(status) : { memory: false, disk: false };

  return (
    <TodayCard
      id="colima"
      title="Colima"
      header="none"
      onReload={reload}
      className="has-data-[attention=true]:border-warning/70"
      bodyClassName="flex flex-col gap-2 px-4 pt-3 pb-3"
    >
      <div data-attention={warn.memory || warn.disk} className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-wider text-primary uppercase">Colima</span>
        {status ? (
          <Badge variant={status.running ? "info" : "secondary"}>
            {busy ? COLIMA_BUSY[busy] : status.running ? "Running" : "Stopped"}
          </Badge>
        ) : null}
      </div>
      <LoadState state={value} />
      {status ? (
        <>
          {status.running ? (
            <ColimaMeter
              label="Mem"
              hint="Memory inside the Colima VM"
              value={gb(status.memoryUsed)}
              detail={`of ${gb(status.memoryTotal)}`}
              filled={percent(status.memoryUsed, status.memoryTotal)}
              warn={warn.memory}
            />
          ) : null}
          <ColimaMeter
            label="Disk"
            hint="Colima's size on the Mac, against the 50 GB warning"
            value={gb(status.diskOnMac)}
            detail={`of ${gb(DISK_WARN)}`}
            filled={percent(status.diskOnMac, DISK_WARN)}
            warn={warn.disk}
          />
          {warn.memory || warn.disk ? (
            <p className="text-xs text-warning-foreground">
              {warn.memory ? "Memory is full: restart it." : "Taking a lot of disk: purge it."}
            </p>
          ) : null}
          {confirm ? (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <span className="text-xs text-muted-foreground">
                {confirm === "purge" ? "Delete unused images and cache?" : "Stop Colima?"}
              </span>
              <Button size="xs-pill" variant="destructive" onClick={() => run(confirm)}>
                Yes
              </Button>
              <Button size="xs-pill" variant="outline" onClick={() => setConfirm(null)}>
                No
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <IconButton
                label={status.running ? "Restart" : "Start"}
                variant="outline"
                disabled={busy !== null}
                onClick={() => press(status.running ? "restart" : "start")}
              >
                {status.running ? <RotateCwIcon aria-hidden /> : <PlayIcon aria-hidden />}
              </IconButton>
              {status.running ? (
                <IconButton
                  label="Stop"
                  variant="outline"
                  disabled={busy !== null}
                  onClick={() => press("stop")}
                >
                  <SquareIcon aria-hidden />
                </IconButton>
              ) : null}
              <IconButton
                label="Purge: delete unused images and cache"
                variant="outline"
                disabled={busy !== null || !status.running}
                onClick={() => press("purge")}
              >
                <Trash2Icon aria-hidden />
              </IconButton>
            </div>
          )}
        </>
      ) : null}
      {error ? <ErrorLine>{error}</ErrorLine> : null}
    </TodayCard>
  );
}

function HogRow({
  hog,
  largest,
  busy,
  armed,
  disabled,
  onQuit,
  onArm,
  onForceQuit,
  onDisarm,
}: {
  hog: Hog;
  largest: number;
  busy: boolean;
  armed: boolean;
  disabled: boolean;
  onQuit: () => void;
  onArm: () => void;
  onForceQuit: () => void;
  onDisarm: () => void;
}) {
  return (
    <li
      data-busy={busy}
      onMouseLeave={armed ? onDisarm : undefined}
      className="flex items-center gap-2.5 py-1.5 data-[busy=true]:opacity-50"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex min-w-0 justify-between gap-2">
          <SharedTooltipTrigger
            label={hogDetail(hog)}
            render={
              <span className="truncate text-foreground">
                {hog.name}
                {hog.processes > 1 ? (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {" "}
                    · {hog.processes}
                  </span>
                ) : null}
              </span>
            }
          />
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            {size(hog.memory)}
          </span>
        </div>
        <div
          className="h-0.5 rounded-full bg-linear-to-r from-primary/40 to-primary"
          style={{ width: `${barPercent(hog, largest)}%` }}
        />
      </div>
      <div className="flex shrink-0 gap-1">
        <Button
          size="xs-pill"
          variant="outline"
          disabled={disabled}
          aria-label={`Quit ${hog.name}`}
          onClick={onQuit}
        >
          Quit
        </Button>
        <Button
          size="xs-pill"
          variant={armed ? "destructive" : "destructive-outline"}
          disabled={disabled}
          aria-label={armed ? `Confirm force quit ${hog.name}` : `Force quit ${hog.name}`}
          onClick={armed ? onForceQuit : onArm}
        >
          {armed ? "Confirm" : "Force quit"}
        </Button>
      </div>
    </li>
  );
}

/** The apps using the most memory, largest first, each with Quit and a two-click Force quit. */
export function MemoryCard() {
  const { value, reload } = usePolled(readHogs, LOADING, HOGS_POLL_MS);
  /** The app whose Force quit was clicked once and waits for the confirming click. */
  const [arming, setArming] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  /** The pending reread after a quit, and whether the card is still on the page to run it. */
  const settle = useRef<{ timer: ReturnType<typeof setTimeout> | undefined; mounted: boolean }>({
    timer: undefined,
    mounted: false,
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- drops the pending reread after a quit when the card goes away
  useEffect(() => {
    const current = settle.current;
    current.mounted = true;
    return () => {
      current.mounted = false;
      clearTimeout(current.timer);
    };
  }, []);

  const act = (key: string, work: () => Promise<string | null>) => {
    setBusy(key);
    setArming(null);
    setError("");
    void work().then((failure) => {
      const current = settle.current;
      if (!current.mounted) return;
      if (failure) setError(failure);
      clearTimeout(current.timer);
      current.timer = setTimeout(() => {
        setBusy(null);
        void reload();
      }, QUIT_SETTLE_MS);
    });
  };

  const hogs = value.kind === "ready" ? value.data : null;
  const largest = hogs?.[0]?.memory ?? 0;

  return (
    <TodayCard
      id="memory"
      title="Memory hogs"
      note="Largest first, helpers counted with their app"
      onReload={reload}
    >
      <LoadState state={value} />
      {hogs && hogs.length === 0 ? <Empty>Nothing to show.</Empty> : null}
      {hogs && hogs.length > 0 ? (
        <>
          {error ? <ErrorLine>{error}</ErrorLine> : null}
          <ul className="divide-y divide-border/50">
            {hogs.map((hog) => (
              <HogRow
                key={hog.key}
                hog={hog}
                largest={largest}
                busy={busy === hog.key}
                armed={arming === hog.key}
                disabled={busy !== null}
                onQuit={() => act(hog.key, () => quitApp(hog.key))}
                onArm={() => setArming(hog.key)}
                onForceQuit={() => act(hog.key, () => forceQuitApp(hog.key))}
                onDisarm={() => setArming(null)}
              />
            ))}
          </ul>
        </>
      ) : null}
    </TodayCard>
  );
}
