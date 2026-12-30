import { PokemonSuggestion } from '../models/pokemon.model';
import {
  maxNationalIdOf,
  normalizeSearch,
  parseIdQuery,
  parseSearch,
  suggestPokemon,
} from './pokemon-search';

const CATALOG: PokemonSuggestion[] = [
  { id: 252, name: 'treecko' },
  { id: 25, name: 'pikachu' },
  { id: 2, name: 'ivysaur' },
  { id: 122, name: 'mr-mime' },
  { id: 10001, name: 'deoxys-attack' },
  { id: 386, name: 'deoxys-normal' },
  { id: 250, name: 'ho-oh' },
  { id: 10033, name: 'venusaur-mega' },
];

const ids = (query: string, limit = 8): number[] =>
  suggestPokemon(query, CATALOG, limit).map((entry) => entry.id);

describe('pokemon-search', () => {
  it('S7.16: normalizeSearch produces PokeAPI slugs', () => {
    const cases: Array<[string, string]> = [
      ['Mr. Mime', 'mr-mime'],
      ['Flabébé', 'flabebe'],
      ['Farfetch’d', 'farfetchd'],
      ["Farfetch'd", 'farfetchd'],
      ['Type: Null', 'type-null'],
      ['Nidoran♀', 'nidoran-f'],
      ['Nidoran♂', 'nidoran-m'],
      ['  Tapu   Koko ', 'tapu-koko'],
      ['Ho-Oh', 'ho-oh'],
      ['--', ''],
    ];
    for (const [query, slug] of cases) {
      expect(normalizeSearch(query)).withContext(query).toBe(slug);
    }
  });

  it('S7.12: parseIdQuery reads plain, prefixed and zero-padded numbers', () => {
    for (const query of ['25', '#25', '025', ' # 25 ']) {
      expect(parseIdQuery(query)).withContext(query).toBe(25);
    }
    for (const query of ['', '#', '2a', 'porygon2', '-5', '2.5']) {
      expect(parseIdQuery(query)).withContext(query).toBeNull();
    }
  });

  it('S7.12: parseSearch accepts national and form ids', () => {
    for (const id of [1, 4, 1025, 10001]) {
      expect(parseSearch(String(id), CATALOG, 1025)).toEqual({
        kind: 'id',
        id,
      });
    }
  });

  it('S7.13: parseSearch rejects ids outside the valid ranges', () => {
    for (const id of [0, 1026, 5000, 10000]) {
      expect(parseSearch(String(id), CATALOG, 1025)).toEqual({
        kind: 'invalid-id',
        id,
      });
    }
    expect(parseSearch('9'.repeat(30), CATALOG, 1025).kind).toBe('invalid-id');
  });

  it('S7.12: a larger catalog extends the national range and a partial one never shrinks it', () => {
    const extended = [...CATALOG, { id: 1030, name: 'new-species' }];

    expect(maxNationalIdOf(CATALOG)).toBe(1025);
    expect(maxNationalIdOf(extended)).toBe(1030);
    expect(parseSearch('1030', extended, 1030).kind).toBe('id');
    expect(parseSearch('900', CATALOG, 386).kind).toBe('id');
  });

  it('S7.14: parseSearch resolves type queries', () => {
    expect(parseSearch('Tipo: Eléctrico', CATALOG, 1025)).toEqual({
      kind: 'type',
      slug: 'electric',
    });
  });

  it('S7.15: parseSearch treats partial type names as names', () => {
    expect(parseSearch('Dragonite', CATALOG, 1025)).toEqual({
      kind: 'name',
      slug: 'dragonite',
    });
  });

  it('S7.19: queries shorter than two characters after normalizing are empty', () => {
    for (const query of ['', '   ', 'a', '?!', 'a.']) {
      expect(parseSearch(query, CATALOG, 1025))
        .withContext(query)
        .toEqual({ kind: 'empty' });
    }
  });

  it('S7.17: a species prefix resolves to the lowest national form', () => {
    expect(parseSearch('deoxys', CATALOG, 1025)).toEqual({
      kind: 'name',
      slug: 'deoxys-normal',
    });
  });

  it('S7.17: exact names win over prefixes and form-only prefixes are ignored', () => {
    const catalog = [...CATALOG, { id: 300, name: 'deoxys' }];

    expect(parseSearch('deoxys', catalog, 1025)).toEqual({
      kind: 'name',
      slug: 'deoxys',
    });
    expect(parseSearch('venusaur', CATALOG, 1025)).toEqual({
      kind: 'name',
      slug: 'venusaur',
    });
  });

  it('S7.20: path characters never survive in the slug', () => {
    expect(parseSearch('../x?y=1', CATALOG, 1025)).toEqual({
      kind: 'name',
      slug: 'x-y-1',
    });
  });

  it('S7.18: numeric suggestions put the exact id first and honor the limit', () => {
    expect(ids('2')).toEqual([2, 25, 250, 252]);
    expect(ids('#025', 2)).toEqual([25, 250]);
    expect(ids('0')).toEqual([]);
  });

  it('S7.18: name suggestions ignore punctuation, spacing and hyphens', () => {
    for (const query of ['mr mime', 'Mr. Mime', 'mrmime', 'mr-m']) {
      expect(ids(query)[0]).withContext(query).toBe(122);
    }
  });

  it('S7.18: suggestions rank prefix, substring and fuzzy matches in that order', () => {
    const catalog = [
      { id: 1, name: 'pikachx' },
      { id: 2, name: 'mega-pikachu' },
      { id: 3, name: 'pikachu' },
    ];

    expect(suggestPokemon('pikachu', catalog, 8).map((e) => e.id)).toEqual([
      3, 2, 1,
    ]);
  });

  it('S7.18: too short or symbol-only queries suggest nothing', () => {
    for (const query of ['', 'p', '??', '#']) {
      expect(ids(query)).withContext(query).toEqual([]);
    }
  });
});
