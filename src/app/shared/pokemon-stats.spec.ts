import { apiStats } from '../testing/active-team.fixtures';
import { PokemonStats } from './interfaces';
import {
  MAX_EV_PER_STAT,
  STAT_KEYS,
  mapStats,
  toApiStats,
} from './pokemon-stats';

const STATS: PokemonStats = {
  hp: 1,
  attack: 2,
  defense: 3,
  specialAttack: 4,
  specialDefense: 5,
  speed: 6,
};

describe('pokemon-stats', () => {
  it('lists the six stats in PokeAPI order', () => {
    expect(STAT_KEYS.join()).toBe(Object.keys(STATS).join());
  });

  it('caps each stat at 252 EVs', () => {
    expect(MAX_EV_PER_STAT).toBe(252);
  });

  it('mapStats builds one value per stat', () => {
    expect(mapStats((key) => STATS[key] * 2)).toEqual({
      hp: 2,
      attack: 4,
      defense: 6,
      specialAttack: 8,
      specialDefense: 10,
      speed: 12,
    });
  });

  it('toApiStats renames the special stats and keeps every value', () => {
    expect(toApiStats(STATS)).toEqual(apiStats(1, 2, 3, 4, 5, 6));
  });
});
