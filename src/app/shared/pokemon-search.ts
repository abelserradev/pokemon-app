import { PokemonSuggestion } from '../models/pokemon.model';
import { findTypeByQuery } from './pokemon-types';

export const LAST_NATIONAL_ID = 1025;
/** PokeAPI numbers alternate forms from here; the gap after the last species is empty. */
export const FIRST_FORM_ID = 10001;
const MIN_QUERY_LENGTH = 2;
const ID_QUERY = /^#?\s*(\d+)$/;

export type ParsedSearch =
  | { kind: 'id'; id: number }
  | { kind: 'invalid-id'; id: number }
  | { kind: 'type'; slug: string }
  | { kind: 'name'; slug: string }
  | { kind: 'empty' };

export interface ScoredSuggestion extends PokemonSuggestion {
  score: number;
}

/** Turns free text into a PokeAPI slug. The output only contains `[a-z0-9-]`. */
export function normalizeSearch(query: string): string {
  return (query ?? '')
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/♀/g, ' f')
    .replace(/♂/g, ' m')
    .replace(/['’.:]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Reads `25`, `#25`, `025` or `# 25`; null when the query is not a number. */
export function parseIdQuery(query: string): number | null {
  const match = ID_QUERY.exec((query ?? '').trim());
  return match ? parseInt(match[1], 10) : null;
}

/** Highest national species id, never below the last known one. */
export function maxNationalIdOf(catalog: readonly PokemonSuggestion[]): number {
  let max = LAST_NATIONAL_ID;
  for (const { id } of catalog) {
    if (id > max && id < FIRST_FORM_ID) {
      max = id;
    }
  }
  return max;
}

/** Decides what a submitted query means. Order matters: id, type, then name. */
export function parseSearch(
  query: string,
  catalog: readonly PokemonSuggestion[] = [],
  maxNationalId: number = LAST_NATIONAL_ID,
): ParsedSearch {
  const id = parseIdQuery(query);
  if (id !== null) {
    const lastNational = Math.max(LAST_NATIONAL_ID, maxNationalId);
    const isNational = id >= 1 && id <= lastNational;
    // Beyond the safe integer range the id would reach the URL in exponent notation.
    const isForm = id >= FIRST_FORM_ID && Number.isSafeInteger(id);
    return isNational || isForm
      ? { kind: 'id', id }
      : { kind: 'invalid-id', id };
  }

  const slug = normalizeSearch(query);
  const type = findTypeByQuery(slug);
  if (type) {
    return { kind: 'type', slug: type };
  }
  if (slug.length < MIN_QUERY_LENGTH) {
    return { kind: 'empty' };
  }
  return { kind: 'name', slug: resolveCatalogName(slug, catalog) };
}

// Some species only exist in /pokemon under their default form (deoxys → deoxys-normal).
function resolveCatalogName(
  slug: string,
  catalog: readonly PokemonSuggestion[],
): string {
  const prefix = `${slug}-`;
  let defaultForm: PokemonSuggestion | null = null;
  for (const entry of catalog) {
    if (entry.name === slug) {
      return slug;
    }
    if (
      entry.id < FIRST_FORM_ID &&
      entry.name.startsWith(prefix) &&
      (!defaultForm || entry.id < defaultForm.id)
    ) {
      defaultForm = entry;
    }
  }
  return defaultForm ? normalizeSearch(defaultForm.name) : slug;
}

export function suggestPokemon(
  query: string,
  catalog: readonly PokemonSuggestion[],
  limit: number,
): ScoredSuggestion[] {
  const id = parseIdQuery(query);
  if (id !== null) {
    return suggestById(id, catalog, limit);
  }

  // An empty slug would be a prefix of every name.
  const slug = normalizeSearch(query);
  if (slug.length < MIN_QUERY_LENGTH) {
    return [];
  }
  const compactSlug = withoutHyphens(slug);

  const matches: ScoredSuggestion[] = [];
  for (const entry of catalog) {
    const score = scoreName(entry.name, slug, compactSlug);
    if (score > 0) {
      matches.push({ ...entry, score });
    }
  }
  return matches.sort((a, b) => b.score - a.score).slice(0, limit);
}

function suggestById(
  id: number,
  catalog: readonly PokemonSuggestion[],
  limit: number,
): ScoredSuggestion[] {
  if (id < 1) {
    return [];
  }
  const prefix = String(id);
  // Ascending order puts the exact id before every longer id that starts with it.
  return catalog
    .filter((entry) => String(entry.id).startsWith(prefix))
    .sort((a, b) => a.id - b.id)
    .slice(0, limit)
    .map((entry) => ({ ...entry, score: entry.id === id ? 100 : 90 }));
}

const withoutHyphens = (slug: string): string => slug.replace(/-/g, '');

function scoreName(name: string, slug: string, compactSlug: string): number {
  // Comparing without hyphens lets "mrmime" find "mr-mime".
  const compactName = name.includes('-') ? withoutHyphens(name) : name;
  if (name.startsWith(slug) || compactName.startsWith(compactSlug)) return 100;
  if (name.includes(slug) || compactName.includes(compactSlug)) return 80;

  const maxLength = Math.max(name.length, slug.length);
  // The edit distance is at least the length gap, so most names skip the matrix.
  if (fuzzyScore(Math.abs(name.length - slug.length), maxLength) === 0) {
    return 0;
  }
  return fuzzyScore(levenshteinDistance(name, slug), maxLength);
}

function fuzzyScore(distance: number, maxLength: number): number {
  const similarity = ((maxLength - distance) / maxLength) * 60;
  return similarity > 40 ? similarity : 0;
}

function levenshteinDistance(a: string, b: string): number {
  const row = Array.from({ length: a.length + 1 }, (_, j) => j);
  for (let i = 1; i <= b.length; i++) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= a.length; j++) {
      const above = row[j];
      row[j] =
        b.charAt(i - 1) === a.charAt(j - 1)
          ? diagonal
          : Math.min(above + 1, row[j - 1] + 1, diagonal + 1);
      diagonal = above;
    }
  }
  return row[a.length];
}
