import { NATURE_OPTIONS } from '../testing/team.fixtures';
import { NATURES, findNature } from './natures';

describe('natures', () => {
  it('S13.2: lists the 25 natures in Spanish order with their modifiers', () => {
    expect(NATURES.map((n) => [n.slug, n.label])).toEqual(NATURE_OPTIONS);
  });

  it('S13.1: finds a nature by slug or Spanish name ignoring case and accents', () => {
    for (const value of ['lonely', ' LONELY ', 'Huraña', 'hurana']) {
      expect(findNature(value)?.slug).withContext(value).toBe('lonely');
    }
  });

  it('S13.14: unknown or missing values match nothing', () => {
    for (const value of ['Legendaria', 'constructor', '', null, undefined]) {
      expect(findNature(value)).withContext(String(value)).toBeNull();
    }
  });
});
