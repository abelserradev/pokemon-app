import type { PokemonStats } from './interfaces';

export const STAT_KEYS = [
  'hp',
  'attack',
  'defense',
  'specialAttack',
  'specialDefense',
  'speed',
] as const satisfies readonly (keyof PokemonStats)[];
export type StatKey = (typeof STAT_KEYS)[number];
export const MAX_EV_PER_STAT = 252;

// The backend keys stats with PokeAPI names.
const API_STAT_KEYS: Readonly<Record<StatKey, string>> = {
  hp: 'hp',
  attack: 'attack',
  defense: 'defense',
  specialAttack: 'special-attack',
  specialDefense: 'special-defense',
  speed: 'speed',
};

export function mapStats<T>(read: (key: StatKey) => T): Record<StatKey, T> {
  return Object.fromEntries(STAT_KEYS.map((key) => [key, read(key)])) as Record<
    StatKey,
    T
  >;
}

export function toApiStats(stats: PokemonStats): Record<string, number> {
  return Object.fromEntries(
    STAT_KEYS.map((key) => [API_STAT_KEYS[key], stats[key]]),
  );
}
