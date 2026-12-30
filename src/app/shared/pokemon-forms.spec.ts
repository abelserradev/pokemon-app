import { PokemonSpecies } from '../models/pokeapi-extra.model';
import {
  describeTrigger,
  describeTriggers,
  isAlternateForm,
  listForms,
} from './pokemon-forms';

const species = (name: string, ...others: string[]): PokemonSpecies => ({
  id: 1,
  name,
  evolutionChainId: null,
  varieties: [name, ...others].map((slug, i) => ({
    isDefault: i === 0,
    pokemon: { id: i === 0 ? 1 : 10000 + i, name: slug },
  })),
});
const labels = (s: PokemonSpecies): string[] =>
  listForms(s).map((o) => o.label);

describe('pokemon-forms', () => {
  it('S11.1: the base form goes first and the rest keep API order', () => {
    const meowth = species('meowth', 'meowth-alola', 'meowth-gmax');
    meowth.varieties.reverse();
    expect(listForms(meowth).map((o) => `${o.kind}:${o.label}`)).toEqual([
      'base:Forma base',
      'gmax:Gigamax',
      'regional:Forma de Alola',
    ]);
  });

  it('S11.7: out-of-scope varieties are left out', () => {
    expect(
      labels(
        species(
          'raticate',
          'raticate-totem-alola',
          'raticate-alola-cap',
          'raticate-primal',
          'other-mega',
          'raticate-alola',
        ),
      ),
    ).toEqual(['Forma base', 'Forma de Alola']);
  });

  it('S11.7: variants get a distinguishing suffix', () => {
    expect(labels(species('absol', 'absol-mega', 'absol-mega-z'))).toEqual([
      'Forma base',
      'Mega',
      'Mega Z',
    ]);
    expect(labels(species('meowstic', 'meowstic-male-mega'))).toEqual([
      'Forma base',
      'Mega (Male)',
    ]);
    expect(labels(species('urshifu', 'urshifu-rapid-strike-gmax'))).toEqual([
      'Forma base',
      'Gigamax (Rapid Strike)',
    ]);
    expect(
      labels(
        species(
          'darmanitan',
          'darmanitan-galar-standard',
          'darmanitan-galar-zen',
        ),
      ),
    ).toEqual(['Forma base', 'Forma de Galar', 'Forma de Galar (modo Daruma)']);
  });

  it('S11.7: colliding labels fall back to the slug and then the id', () => {
    expect(
      labels(species('x', 'x-galar', 'x-galar-standard', 'x-galar-standard')),
    ).toEqual([
      'Forma base',
      'Forma de Galar',
      'X Galar Standard',
      'X Galar Standard #10003',
    ]);
  });

  it('S11.8: no in-scope varieties gives an empty list', () => {
    expect(listForms(species('kyogre', 'kyogre-primal'))).toEqual([]);
    expect(listForms(species('meganium'))).toEqual([]);
  });

  it('S11.5: each trigger has its wording', () => {
    expect(
      describeTrigger({ trigger: 'held-item', name: 'mewtwonite-x' }),
    ).toBe('Llevar equipado: Mewtwonite X');
    expect(describeTrigger({ trigger: 'held-item', name: 'fire-stone' })).toBe(
      'Llevar equipado: Piedra Fuego',
    );
    expect(describeTrigger({ trigger: 'gigantamax-factor' })).toBe(
      'Tener el factor Gigamax',
    );
    expect(
      describeTrigger({
        trigger: 'ability',
        name: 'zen-mode',
        baseForm: 'darmanitan-standard',
      }),
    ).toBe('Habilidad: Zen Mode (desde Darmanitan Standard)');
    expect(describeTrigger({ trigger: 'move', name: 'relic-song' })).toBe(
      'Conocer el movimiento: Relic Song',
    );
    expect(describeTrigger({ trigger: 'toString' })).toBe(
      'Condición especial: Tostring',
    );
    expect(describeTrigger({ trigger: 'held-item' })).toBe(
      'Condición especial: Held Item',
    );
  });

  it('S11.5: repeated conditions appear once', () => {
    const gmax = { trigger: 'gigantamax-factor' };
    expect(describeTriggers([gmax, { ...gmax }])).toEqual([
      'Tener el factor Gigamax',
    ]);
  });

  it('S11.7: isAlternateForm recognises in-scope names of that species', () => {
    expect(isAlternateForm('mewtwo', 'mewtwo-mega-x')).toBeTrue();
    expect(isAlternateForm('mewtwo', 'mewtwo')).toBeFalse();
    expect(isAlternateForm('pikachu', 'pikachu-alola-cap')).toBeFalse();
    expect(isAlternateForm('mew', 'mewtwo-mega-x')).toBeFalse();
  });
});
