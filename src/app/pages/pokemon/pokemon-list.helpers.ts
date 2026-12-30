const TOUCH_QUERY = '(hover: none), (pointer: coarse)';

/** Touch screens have no hover, so stats start expanded there. */
export function isTouchDevice(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia(TOUCH_QUERY)?.matches === true
  );
}

export function idsInRange(
  ids: readonly number[],
  range: { start: number; end: number },
): number[] {
  const inRange = new Set(
    ids.filter((id) => id >= range.start && id <= range.end),
  );
  return [...inRange].sort((a, b) => a - b);
}

export function countPages(total: number, perPage: number): number {
  return Math.ceil(total / perPage);
}

/** Keeps a restored page inside the available range. */
export function clampPage(page: number, totalPages: number): number {
  return Math.max(1, Math.min(page, totalPages));
}

export function pageSlice<T>(
  items: readonly T[],
  page: number,
  perPage: number,
): T[] {
  const start = (page - 1) * perPage;
  return items.slice(start, start + perPage);
}

/**
 * Runs `task` over `items` with bounded concurrency and keeps their order.
 * Once `isStale` turns true no further items are started.
 */
export async function mapWithLimit<T, R>(
  items: readonly T[],
  limit: number,
  task: (item: T) => Promise<R>,
  isStale: () => boolean = () => false,
): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length && !isStale()) {
      const index = next++;
      results[index] = await task(items[index]);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker),
  );
  return results;
}
