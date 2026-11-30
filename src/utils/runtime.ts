/** État runtime mutable (hors React) partagé entre l'UI, les interactions et le rendu. */

/** Animation "pop" des briques fraîchement posées : id -> timestamp de départ (ms). */
export const popAnim = new Map<string, number>();

export function markPlaced(ids: string[]) {
  const now = performance.now();
  for (const id of ids) popAnim.set(id, now);
}

/** Touches maintenues */
export const keys = { space: false };
