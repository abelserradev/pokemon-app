import { HELD_ITEMS, heldItemLabel, parseHeldItem } from './held-items';

describe('held-items', () => {
  it('S13.2: every catalog item round-trips between slug and name', () => {
    expect(HELD_ITEMS.length).toBe(23);
    for (const { slug, name } of HELD_ITEMS) {
      expect(heldItemLabel(slug)).toBe(name);
      expect(parseHeldItem(name)).toEqual({ valid: true, value: slug });
    }
  });

  it('S13.3: catalog matches ignore case, accents and spaces', () => {
    expect(parseHeldItem('  energia POTENCIADORA ')).toEqual({
      valid: true,
      value: 'booster-energy',
    });
    expect(parseHeldItem('Life-Orb')).toEqual({
      valid: true,
      value: 'life-orb',
    });
  });

  it('S13.3: free text is trimmed and keeps its spelling', () => {
    expect(parseHeldItem('  Charizardita X ')).toEqual({
      valid: true,
      value: 'Charizardita X',
    });
    expect(parseHeldItem('constructor')).toEqual({
      valid: true,
      value: 'constructor',
    });
    expect(parseHeldItem('Poción')).toEqual({
      valid: true,
      value: 'Poción',
    });
  });

  it('S13.6: blank text clears the item', () => {
    expect(parseHeldItem('   ')).toEqual({ valid: true, value: null });
  });

  it('S13.12: rejects disallowed characters and more than 100 characters', () => {
    for (const text of ['<b>x</b>', 'Restos!', 'a&b', 'a'.repeat(101)]) {
      expect(parseHeldItem(text).valid).withContext(text).toBeFalse();
    }
    expect(parseHeldItem('a'.repeat(100)).valid).toBeTrue();
  });

  it('S13.14: unknown stored values are shown verbatim', () => {
    expect(heldItemLabel(' <b>Orbe</b> ')).toBe(' <b>Orbe</b> ');
    expect(heldItemLabel(null)).toBe('');
  });
});
