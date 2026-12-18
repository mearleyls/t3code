import { invokeJarwin } from "../../jarwinBridge";
import { type Loaded, loadedFrom } from "../loaded";
import { runJarwin } from "./run";

export interface Track {
  readonly state: "playing" | "paused";
  readonly name: string;
  readonly artist: string;
  /** Seconds into the track. */
  readonly position: number;
  /** Track length in seconds. */
  readonly duration: number;
}

/** What Spotify is doing: a track, nothing loaded, or not running. */
export type Player =
  | { readonly kind: "track"; readonly track: Track }
  | { readonly kind: "stopped" }
  | { readonly kind: "closed" };

export type SpotifyAction = "prev" | "toggle" | "next";

// Control and bidi characters a track name can carry.
const UNPRINTABLE = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu;

const clean = (text: string) => text.replace(UNPRINTABLE, " ").trim();

/**
 * Reads Jarwin's `spotify_state` line: `closed`, `stopped`, or the player state, track, artist,
 * position in seconds and duration in milliseconds, separated by tabs.
 */
export function parsePlayer(out: string): Player {
  const text = out.trim();
  if (text === "closed") return { kind: "closed" };
  const [state, name, artist, position, duration] = text.split("\t");
  if ((state !== "playing" && state !== "paused") || !name) return { kind: "stopped" };
  // AppleScript writes the decimal with the locale's separator.
  const seconds = Number(String(position).replace(",", "."));
  const length = Number(duration) / 1000;
  return {
    kind: "track",
    track: {
      state,
      name: clean(name),
      artist: clean(artist ?? ""),
      position: Number.isFinite(seconds) ? seconds : 0,
      duration: Number.isFinite(length) ? length : 0,
    },
  };
}

/** Seconds as `m:ss`. */
export function mmss(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** How far through the track playback is, 0 to 100. */
export function progressPercent(track: Track): number {
  return track.duration > 0 ? Math.min(100, (track.position / track.duration) * 100) : 0;
}

export async function readPlayer(): Promise<Loaded<Player>> {
  const result = await invokeJarwin<string>("spotify_state");
  return loadedFrom(result.ok ? { ok: true, value: parsePlayer(result.value) } : result);
}

export const controlSpotify = (action: SpotifyAction) => runJarwin("spotify_control", { action });
