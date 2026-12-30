import {
  Defender,
  Matchup,
  computeMatchups,
  defendingTypes,
  formatMultiplier,
} from './type-matchups';

const defender = (
  slug: string,
  double: string[] = [],
  half: string[] = [],
  none: string[] = [],
): Defender => ({
  slug,
  damageFrom: { double, half, none },
});
const summary = (items: Matchup[]): string[] =>
  items.map((m) => `${m.type}:${m.multiplier}`);

describe('type-matchups', () => {
  const fire = defender(
    'fire',
    ['ground', 'rock', 'water'],
    ['bug', 'grass', 'ice'],
  );
  const flying = defender(
    'flying',
    ['rock', 'electric', 'ice'],
    ['bug', 'grass'],
    ['ground'],
  );

  it('S10.1: a single type splits into weaknesses, resistances and immunities', () => {
    const result = computeMatchups([fire]);
    expect(summary(result.weak)).toEqual(['water:2', 'rock:2', 'ground:2']);
    expect(summary(result.resist)).toEqual(['bug:0.5', 'ice:0.5', 'grass:0.5']);
    expect(result.immune).toEqual([]);
    expect(result.weak[0].label).toBe('Agua');
  });

  it('S10.2: two types multiply and the strongest effect comes first', () => {
    const result = computeMatchups([
      defender('fire', ['rock', 'water'], ['bug', 'steel', 'ice']),
      defender('flying', ['rock', 'ice'], ['bug']),
    ]);
    expect(summary(result.weak)).toEqual(['rock:4', 'water:2']);
    expect(summary(result.resist)).toEqual(['bug:0.25', 'steel:0.5']);
  });

  it('S10.3: immunity wins regardless of defender order', () => {
    for (const pair of [
      [fire, flying],
      [flying, fire],
    ]) {
      expect(summary(computeMatchups(pair).immune)).toEqual(['ground:0']);
    }
  });

  it('S10.4: repeated defenders and unknown attackers are ignored', () => {
    const odd = defender('normal', ['stellar', 'fighting']);
    expect(summary(computeMatchups([odd, odd]).weak)).toEqual(['fighting:2']);
  });

  it('S10.5: defendingTypes keeps at most two known distinct types', () => {
    expect(
      defendingTypes(['stellar', 'fire', 'fire', 'flying', 'water']),
    ).toEqual(['fire', 'flying']);
    expect(defendingTypes([])).toEqual([]);
  });

  it('S10.7: multipliers use a decimal comma', () => {
    expect([4, 2, 0.5, 0.25, 0].map(formatMultiplier)).toEqual([
      '×4',
      '×2',
      '×0,5',
      '×0,25',
      '×0',
    ]);
  });
});
