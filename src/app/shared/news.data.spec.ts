import { artwork } from '../testing/pokeapi.fixtures';
import {
  NEWS_CHECKED_ON,
  NEWS_ITEMS,
  formatNewsDate,
  newsArtwork,
} from './news.data';

describe('news.data', () => {
  it('S12.1: keeps unique card ids and unique links inside each card', () => {
    const ids = NEWS_ITEMS.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const item of NEWS_ITEMS) {
      const linked = item.links.map((link) => link.pokemonId);
      expect(new Set(linked).size).withContext(item.id).toBe(linked.length);
    }
  });

  it('S12.1: uses the official artwork of the first link', () => {
    const [first] = NEWS_ITEMS;
    expect(
      newsArtwork({
        ...first,
        links: [
          { label: 'Ditto', pokemonId: 132 },
          { label: 'Mega-Latias', pokemonId: 10062 },
        ],
      }),
    ).toBe(artwork(132));
  });

  it('S12.1: formats the review date in Spanish', () => {
    expect(formatNewsDate(NEWS_CHECKED_ON)).toBe('30 de diciembre de 2026');
    expect(formatNewsDate('2027-01-01')).toBe('1 de enero de 2027');
    expect(formatNewsDate('2028-02-29')).toBe('29 de febrero de 2028');
  });

  it('S12.1: returns malformed dates unchanged', () => {
    for (const value of ['', '30/12/2026', '2026-13-01', '2026-02-30']) {
      expect(formatNewsDate(value)).withContext(value).toBe(value);
    }
  });

  it('S12.3: every source is an https URL', () => {
    for (const item of NEWS_ITEMS) {
      expect(new URL(item.sourceUrl).protocol)
        .withContext(item.id)
        .toBe('https:');
    }
  });
});
