import {
  clampPage,
  countPages,
  idsInRange,
  mapWithLimit,
  pageSlice,
} from './pokemon-list.helpers';

describe('pokemon-list helpers', () => {
  it('S7.2: idsInRange keeps inclusive bounds, unique and ascending', () => {
    expect(
      idsInRange([251, 300, 152, 151, 200, 200], { start: 152, end: 251 }),
    ).toEqual([152, 200, 251]);
  });

  it('S7.3: pages hold fixed slices and the last one the remainder', () => {
    const items = [1, 2, 3, 4, 5];

    expect(countPages(items.length, 2)).toBe(3);
    expect(countPages(0, 20)).toBe(0);
    expect(pageSlice(items, 1, 2)).toEqual([1, 2]);
    expect(pageSlice(items, 3, 2)).toEqual([5]);
  });

  it('S7.9: mapWithLimit bounds concurrency and keeps the input order', async () => {
    let active = 0;
    let peak = 0;
    const result = await mapWithLimit([1, 2, 3, 4, 5], 2, async (n) => {
      peak = Math.max(peak, ++active);
      await Promise.resolve();
      active--;
      return n * 10;
    });

    expect(result).toEqual([10, 20, 30, 40, 50]);
    expect(peak).toBe(2);
  });

  it('S7.9: mapWithLimit starts nothing new once stale', async () => {
    const started: number[] = [];
    await mapWithLimit(
      [1, 2, 3, 4],
      1,
      async (n) => started.push(n),
      () => started.length >= 2,
    );

    expect(started).toEqual([1, 2]);
  });

  it('S7.10: clampPage keeps a restored page inside the range', () => {
    expect(clampPage(5, 3)).toBe(3);
    expect(clampPage(0, 3)).toBe(1);
    expect(clampPage(2, 3)).toBe(2);
  });
});
