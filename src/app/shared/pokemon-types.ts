export interface PokemonType {
  readonly slug: string;
  readonly label: string;
}

// Official `es` names from PokeAPI /type/{1..18}. stellar, unknown and shadow are left out.
const TYPE_LABELS: ReadonlyArray<[slug: string, label: string]> = [
  ['normal', 'Normal'],
  ['fighting', 'Lucha'],
  ['flying', 'Volador'],
  ['poison', 'Veneno'],
  ['ground', 'Tierra'],
  ['rock', 'Roca'],
  ['bug', 'Bicho'],
  ['ghost', 'Fantasma'],
  ['steel', 'Acero'],
  ['fire', 'Fuego'],
  ['water', 'Agua'],
  ['grass', 'Planta'],
  ['electric', 'Eléctrico'],
  ['psychic', 'Psíquico'],
  ['ice', 'Hielo'],
  ['dragon', 'Dragón'],
  ['dark', 'Siniestro'],
  ['fairy', 'Hada'],
];

// PokeAPI `es-419` names: accepted when searching, never displayed.
const SEARCH_ALIASES: ReadonlyArray<[alias: string, slug: string]> = [
  ['pelea', 'fighting'],
  ['insecto', 'bug'],
];

const QUERY_PREFIX = 'tipo-';

// Accepts both a search slug and raw text; type names never contain punctuation.
function foldTypeQuery(query: string): string {
  return (query ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .trim()
    .replace(/[\s-]+/g, '-');
}

/** The 18 battle types in Spanish alphabetical order. */
export const POKEMON_TYPES: readonly PokemonType[] = TYPE_LABELS.map(
  ([slug, label]) => ({ slug, label }),
).sort((a, b) => a.label.localeCompare(b.label, 'es'));

// Maps keep arbitrary input such as "constructor" from matching object prototype keys.
const LABEL_BY_SLUG = new Map(TYPE_LABELS);

const SLUG_BY_QUERY = new Map<string, string>([
  ...TYPE_LABELS.flatMap(([slug, label]): Array<[string, string]> => [
    [slug, slug],
    [foldTypeQuery(label), slug],
  ]),
  ...SEARCH_ALIASES,
]);

export function isKnownType(slug: string): boolean {
  return LABEL_BY_SLUG.has(slug);
}

/** Spanish label for a type slug; unknown slugs come back unchanged. */
export function typeLabel(slug: string): string {
  return LABEL_BY_SLUG.get(slug) ?? slug;
}

/** Resolves a whole query ("Fuego", "tipo fuego", "fire") to a type slug. */
export function findTypeByQuery(query: string): string | null {
  const normalized = foldTypeQuery(query);
  const key = normalized.startsWith(QUERY_PREFIX)
    ? normalized.slice(QUERY_PREFIX.length)
    : normalized;
  return SLUG_BY_QUERY.get(key) ?? null;
}
