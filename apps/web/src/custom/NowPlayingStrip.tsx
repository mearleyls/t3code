// oxlint-disable t3code/no-untranslated-copy -- private fork, English only
import { useEffect, useState } from "react";

import { invokeJarwin } from "./jarwinBridge";
import { type Player, parsePlayer, progressPercent } from "./today/machine/spotify";
import { UNREACHABLE_POLL_MS } from "./usePolled";

const POLL_MS = 3000;
const BAR_CELLS = 12;

function useNowPlaying(): { player: Player | null; refresh: () => void } {
  const [player, setPlayer] = useState<Player | null>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- polls Spotify state through the Jarwin bridge, which has no push channel
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      const result = await invokeJarwin<string>("spotify_state");
      if (cancelled) return;
      setPlayer(result.ok ? parsePlayer(result.value) : null);
      const delay = !result.ok && result.unreachable ? UNREACHABLE_POLL_MS : POLL_MS;
      timer = setTimeout(poll, delay);
    };
    void poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  const refresh = async () => {
    const result = await invokeJarwin<string>("spotify_state");
    if (result.ok) setPlayer(parsePlayer(result.value));
  };
  return { player, refresh: () => void refresh() };
}

function ControlButton({
  action,
  label,
  glyph,
  onDone,
}: {
  action: "prev" | "toggle" | "next";
  label: string;
  glyph: string;
  onDone: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      className="rounded px-1 hover:text-foreground"
      onClick={() => {
        void invokeJarwin("spotify_control", { action }).then(onDone, onDone);
      }}
    >
      {glyph}
    </button>
  );
}

/** The current Spotify track with transport buttons. Renders nothing unless a track is loaded. */
export function NowPlayingStrip() {
  const { player, refresh } = useNowPlaying();
  if (player === null || player.kind !== "track") return null;

  const { track } = player;
  const playing = track.state === "playing";
  const filled = Math.round((progressPercent(track) / 100) * BAR_CELLS);
  return (
    <div
      data-now-playing="true"
      className="mb-1.5 flex items-center gap-x-2 px-2 font-mono text-xs text-muted-foreground"
    >
      <span className="text-success">♪</span>
      <span className="truncate">
        <span className="text-foreground">{track.name}</span> · {track.artist}
      </span>
      <span aria-hidden="true" className="shrink-0 text-success">
        {"━".repeat(filled)}
        <span className="text-muted-foreground/40">{"━".repeat(BAR_CELLS - filled)}</span>
      </span>
      <span className="flex shrink-0 items-center">
        <ControlButton action="prev" label="Previous track" glyph="⏮" onDone={refresh} />
        <ControlButton
          action="toggle"
          label={playing ? "Pause" : "Play"}
          glyph={playing ? "⏸" : "▶"}
          onDone={refresh}
        />
        <ControlButton action="next" label="Next track" glyph="⏭" onDone={refresh} />
      </span>
    </div>
  );
}
