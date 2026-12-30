import {
  POKEMON_TYPES,
  findTypeByQuery,
  isKnownType,
  typeLabel,
} from './pokemon-types';

describe('pokemon-types', () => {
  it('S7.1: lists the 18 types once each in Spanish alphabetical order', () => {
    const labels = POKEMON_TYPES.map((type) => type.label);

    expect(new Set(POKEMON_TYPES.map((type) => type.slug)).size).toBe(18);
    expect(labels).toEqual(
      [...labels].sort((a, b) => a.localeCompare(b, 'es')),
    );
    expect(labels[0]).toBe('Acero');
    expect(labels[labels.length - 1]).toBe('Volador');
  });

  it('S7.1: typeLabel returns the Spanish label and falls back to the slug', () => {
    expect(typeLabel('electric')).toBe('Eléctrico');
    expect(typeLabel('dark')).toBe('Siniestro');
    expect(typeLabel('stellar')).toBe('stellar');
  });

  it('S7.1: isKnownType accepts only the 18 slugs', () => {
    expect(POKEMON_TYPES.every((type) => isKnownType(type.slug))).toBeTrue();
    for (const slug of [
      'stellar',
      'unknown',
      'shadow',
      'fuego',
      '',
      'constructor',
      '__proto__',
    ]) {
      expect(isKnownType(slug)).withContext(slug).toBeFalse();
    }
  });

  it('S7.14: findTypeByQuery resolves every slug and label', () => {
    for (const { slug, label } of POKEMON_TYPES) {
      expect(findTypeByQuery(slug)).withContext(slug).toBe(slug);
      expect(findTypeByQuery(label)).withContext(label).toBe(slug);
    }
  });

  it('S7.14: findTypeByQuery ignores case and accents and accepts the tipo prefix and aliases', () => {
    const cases: Array<[string, string]> = [
      ['FUEGO', 'fire'],
      ['  Psíquico ', 'psychic'],
      ['electrico', 'electric'],
      ['tipo fuego', 'fire'],
      ['tipo-dragon', 'dragon'],
      ['pelea', 'fighting'],
      ['Insecto', 'bug'],
    ];
    for (const [query, slug] of cases) {
      expect(findTypeByQuery(query)).withContext(query).toBe(slug);
    }
  });

  it('S7.15: findTypeByQuery rejects partial matches and excluded types', () => {
    for (const query of [
      'dragonite',
      'hawlucha',
      'fueg',
      'tipo',
      'tipo-tipo-fuego',
      'stellar',
      'toString',
      '',
    ]) {
      expect(findTypeByQuery(query)).withContext(query).toBeNull();
    }
  });
});
