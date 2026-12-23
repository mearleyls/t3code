import { useEffect } from "react";

/** How close to an edge, in px, the pointer has to be for a drag to scroll. */
export const EDGE = 60;
/** The fastest scroll, in px per frame, with the pointer at or past the edge. */
export const MAX_SPEED = 20;

type Box = { top: number; bottom: number; left: number; right: number };

/**
 * How fast a drag at (`x`, `y`) scrolls a box: negative is up, positive down, 0 for none. It
 * ramps up over the last `EDGE` px inside an edge and keeps going for `EDGE` px past it, so
 * holding the pointer just above the page still scrolls it.
 */
export function edgeSpeed(box: Box, x: number, y: number): number {
  if (x < box.left || x > box.right || y < box.top - EDGE || y > box.bottom + EDGE) return 0;
  const ramp = (into: number) =>
    Math.ceil(MAX_SPEED * Math.min(1, Math.max(0, (EDGE - into) / EDGE)));
  if (y < box.top + EDGE) return -ramp(y - box.top);
  if (y > box.bottom - EDGE) return ramp(box.bottom - y);
  return 0;
}

/** The scroll to apply for a drag at (`x`, `y`): the smallest marked area that can still move that way. */
function pick(x: number, y: number): { el: HTMLElement; by: number } | null {
  const areas = [...document.querySelectorAll<HTMLElement>("[data-autoscroll]")]
    .map((el) => ({ el, rect: el.getBoundingClientRect() }))
    .toSorted((a, b) => a.rect.width * a.rect.height - b.rect.width * b.rect.height);
  for (const { el, rect } of areas) {
    const by = edgeSpeed(rect, x, y);
    if (by < 0 && el.scrollTop > 0) return { el, by };
    if (by > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) return { el, by };
  }
  return null;
}

/**
 * While `active` (a card is being dragged), scrolls any area marked `data-autoscroll` when the
 * pointer nears its top or bottom edge. HTML5 drags don't scroll on their own, so without this a
 * card can't be dragged past what is on screen.
 */
export function useDragAutoScroll(active: boolean) {
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- follows the pointer during a native drag, which React does not report outside drop targets
  useEffect(() => {
    if (!active) return;
    let x = -1;
    let y = -1;
    let frame = 0;
    const track = (event: DragEvent) => {
      x = event.clientX;
      y = event.clientY;
    };
    const tick = () => {
      const scroll = x >= 0 ? pick(x, y) : null;
      if (scroll) scroll.el.scrollTop += scroll.by;
      frame = requestAnimationFrame(tick);
    };
    document.addEventListener("dragover", track, true);
    frame = requestAnimationFrame(tick);
    return () => {
      document.removeEventListener("dragover", track, true);
      cancelAnimationFrame(frame);
    };
  }, [active]);
}
