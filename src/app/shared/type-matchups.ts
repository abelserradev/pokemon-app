import { POKEMON_TYPES, isKnownType } from './pokemon-types';

const MAX_DEFENDERS = 2;

export interface Defender {
  slug: string;
  damageFrom: { double: string[]; half: string[]; none: string[] };
}

export interface Matchup {
  type: string;
  label: string;
  multiplier: number;
}

export interface TypeMatchups {
  weak: Matchup[];
  resist: Matchup[];
  immune: Matchup[];
}

/** Known, distinct defending types; a Pokémon never has more than two. */
export function defendingTypes(types: readonly string[]): string[] {
  return [...new Set(types)].filter(isKnownType).slice(0, MAX_DEFENDERS);
}

export function computeMatchups(defenders: readonly Defender[]): TypeMatchups {
  const distinct = new Map<string, Defender>();
  for (const defender of defenders) {
    if (!distinct.has(defender.slug)) {
      distinct.set(defender.slug, defender);
    }
  }

  // POKEMON_TYPES is already alphabetical and Array.sort is stable,
  // so sorting by multiplier alone keeps ties in Spanish order.
  const matchups = POKEMON_TYPES.map(({ slug, label }): Matchup => ({
    type: slug,
    label,
    multiplier: [...distinct.values()].reduce(
      (total, defender) => total * factor(defender, slug),
      1,
    ),
  }));

  return {
    weak: matchups
      .filter((m) => m.multiplier > 1)
      .sort((a, b) => b.multiplier - a.multiplier),
    resist: matchups
      .filter((m) => m.multiplier > 0 && m.multiplier < 1)
      .sort((a, b) => a.multiplier - b.multiplier),
    immune: matchups.filter((m) => m.multiplier === 0),
  };
}

export function formatMultiplier(multiplier: number): string {
  return `×${String(multiplier).replace('.', ',')}`;
}

function factor({ damageFrom }: Defender, attacker: string): number {
  if (damageFrom.none.includes(attacker)) {
    return 0;
  }
  if (damageFrom.double.includes(attacker)) {
    return 2;
  }
  return damageFrom.half.includes(attacker) ? 0.5 : 1;
}
