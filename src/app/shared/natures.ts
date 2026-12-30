export interface Nature {
  readonly slug: string;
  readonly name: string;
  /** Name followed by its stat modifiers, e.g. `Alegre (+Velocidad, −At. Esp.)`. */
  readonly label: string;
}

/** Size of the backend `nature` column; the API does not validate it. */
export const NATURE_MAX_LENGTH = 50;

const STAT_LABELS = {
  attack: 'Ataque',
  defense: 'Defensa',
  'special-attack': 'At. Esp.',
  'special-defense': 'Def. Esp.',
  speed: 'Velocidad',
} as const;

type NatureStat = keyof typeof STAT_LABELS;

// Official `es` names from PokeAPI /nature. Neutral natures have no modifiers.
const NATURE_TABLE: ReadonlyArray<
  [slug: string, name: string, increased?: NatureStat, decreased?: NatureStat]
> = [
  ['hardy', 'Fuerte'],
  ['lonely', 'Huraña', 'attack', 'defense'],
  ['brave', 'Audaz', 'attack', 'speed'],
  ['adamant', 'Firme', 'attack', 'special-attack'],
  ['naughty', 'Pícara', 'attack', 'special-defense'],
  ['bold', 'Osada', 'defense', 'attack'],
  ['docile', 'Dócil'],
  ['relaxed', 'Plácida', 'defense', 'speed'],
  ['impish', 'Agitada', 'defense', 'special-attack'],
  ['lax', 'Floja', 'defense', 'special-defense'],
  ['timid', 'Miedosa', 'speed', 'attack'],
  ['hasty', 'Activa', 'speed', 'defense'],
  ['serious', 'Seria'],
  ['jolly', 'Alegre', 'speed', 'special-attack'],
  ['naive', 'Ingenua', 'speed', 'special-defense'],
  ['modest', 'Modesta', 'special-attack', 'attack'],
  ['mild', 'Afable', 'special-attack', 'defense'],
  ['quiet', 'Mansa', 'special-attack', 'speed'],
  ['bashful', 'Tímida'],
  ['rash', 'Alocada', 'special-attack', 'special-defense'],
  ['calm', 'Serena', 'special-defense', 'attack'],
  ['gentle', 'Amable', 'special-defense', 'defense'],
  ['sassy', 'Grosera', 'special-defense', 'speed'],
  ['careful', 'Cauta', 'special-defense', 'special-attack'],
  ['quirky', 'Rara'],
];

/** Lookup key that ignores case, accents and surrounding spaces. */
export function catalogKey(value: string): string {
  return value.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}

function toNature([
  slug,
  name,
  increased,
  decreased,
]: (typeof NATURE_TABLE)[number]): Nature {
  const effect =
    increased && decreased
      ? `+${STAT_LABELS[increased]}, −${STAT_LABELS[decreased]}`
      : 'neutra';
  return { slug, name, label: `${name} (${effect})` };
}

/** The 25 natures in Spanish alphabetical order. */
export const NATURES: readonly Nature[] = NATURE_TABLE.map(toNature).sort(
  (a, b) => a.name.localeCompare(b.name, 'es'),
);

// A Map keeps arbitrary stored text such as "constructor" from matching.
const NATURE_BY_KEY = new Map<string, Nature>(
  NATURES.flatMap((nature): Array<[string, Nature]> => [
    [nature.slug, nature],
    [catalogKey(nature.name), nature],
  ]),
);

/** Finds a nature by PokeAPI slug or Spanish name. */
export function findNature(value: string | null | undefined): Nature | null {
  return value ? (NATURE_BY_KEY.get(catalogKey(value)) ?? null) : null;
}
