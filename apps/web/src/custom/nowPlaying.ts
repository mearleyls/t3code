export type NowPlaying =
  | { readonly kind: "closed" }
  | { readonly kind: "stopped" }
  | {
      readonly kind: "track";
      readonly playing: boolean;
      readonly name: string;
      readonly artist: string;
      /** How far into the track playback is, from 0 to 1. */
      readonly progress: number;
    };

/**
 * Reads Jarwin's Spotify line: `closed`, `stopped`, or the player state, track, artist,
 * position in seconds and duration in milliseconds, separated by tabs.
 */
export function parseNowPlaying(line: string): NowPlaying {
  if (line === "closed") return { kind: "closed" };
  const [state, name, artist, position, duration] = line.split("\t");
  if (state === "stopped" || name === undefined || artist === undefined) {
    return { kind: "stopped" };
  }
  const seconds = Number(position);
  const totalSeconds = Number(duration) / 1000;
  const progress =
    Number.isFinite(seconds) && Number.isFinite(totalSeconds) && totalSeconds > 0
      ? Math.min(1, Math.max(0, seconds / totalSeconds))
      : 0;
  return { kind: "track", playing: state === "playing", name, artist, progress };
}
