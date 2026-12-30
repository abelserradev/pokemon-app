import {
  EvolutionChainNode,
  EvolutionDetail,
} from '../models/pokeapi-extra.model';
import {
  EvolutionNode,
  EvolutionResult,
  buildEvolutionTree,
  describeEvolution,
  pendingFormIds,
  regionalLine,
  resolveEvolutionIds,
} from './evolution-chain';

const node = (
  id: number,
  name: string,
  details: EvolutionDetail[] = [],
  evolvesTo: EvolutionChainNode[] = [],
): EvolutionChainNode => ({
  species: { id, name },
  details,
  evolvesTo,
});
const level = (
  min_level: number,
  extra: EvolutionDetail = {},
): EvolutionDetail => ({
  is_default: true,
  trigger: 'level-up',
  min_level,
  ...extra,
});
const form = (id: number, name: string) => ({ id, name });

const MEOWTH = node(
  52,
  'meowth',
  [],
  [
    node(53, 'persian', [
      level(28),
      level(30, {
        required_pokemon_form: form(10209, 'meowth-alola'),
        evolved_pokemon_form: form(10210, 'persian-alola'),
      }),
    ]),
    node(863, 'perrserker', [
      level(28, { required_pokemon_form: form(10320, 'meowth-galar') }),
    ]),
  ],
);

function tree(result: EvolutionResult): EvolutionNode {
  if (result.kind !== 'tree') {
    throw new Error(`Expected a tree, got ${result.kind}`);
  }
  return result.root;
}

function flatten(root: EvolutionNode): EvolutionNode[] {
  return [root, ...root.children.flatMap(flatten)];
}

const view = (
  chain: EvolutionChainNode,
  speciesId: number,
  pokemonName = '',
  pokemonId = speciesId,
) => tree(buildEvolutionTree(chain, { speciesId, pokemonId, pokemonName }));

describe('evolution-chain', () => {
  it('S9.4: regionalLine recognises regional forms only', () => {
    expect(regionalLine('vulpix-alola')).toBe('alola');
    expect(regionalLine('darmanitan-galar-zen')).toBe('galar');
    expect(regionalLine('tauros-paldea-aqua-breed')).toBe('paldea');
    expect(regionalLine('basculin-white-striped')).toBe('hisui');
    for (const name of [
      'raticate-totem-alola',
      'pikachu-alola-cap',
      'charizard-mega-x',
      '',
      null,
    ]) {
      expect(regionalLine(name)).withContext(String(name)).toBe('base');
    }
  });

  it('S9.5: each line only shows its own descendants', () => {
    expect(flatten(view(MEOWTH, 52, 'meowth')).map((n) => n.name)).toEqual([
      'Meowth',
      'Persian',
    ]);
    expect(
      flatten(view(MEOWTH, 52, 'meowth-alola', 10107)).map((n) => n.name),
    ).toEqual(['Meowth de Alola', 'Persian de Alola']);
    expect(flatten(view(MEOWTH, 863, 'perrserker')).map((n) => n.name)).toEqual(
      ['Meowth de Galar', 'Perrserker'],
    );
  });

  it('S9.11: regional nodes wait for their form unless they are the open Pokémon', () => {
    const root = view(MEOWTH, 52, 'meowth-alola', 10107);
    expect(root.pokemonId).toBe(10107);
    expect(root.condition).toBeNull();
    expect(root.current).toBeTrue();
    expect(pendingFormIds(root)).toEqual([10210]);

    const resolved = resolveEvolutionIds(root, new Map([[10210, 10108]]));
    expect(flatten(resolved).map((n) => n.pokemonId)).toEqual([10107, 10108]);
    expect(root.children[0].pokemonId).toBeNull();
    expect(() => resolveEvolutionIds(root, new Map())).toThrowError(
      /Unresolved/,
    );
  });

  it('S9.7: the main form wins over alternate forms listed earlier', () => {
    const chain = node(
      744,
      'rockruff',
      [],
      [
        node(745, 'lycanroc', [
          level(25, {
            time_of_day: 'night',
            evolved_pokemon_form: form(10228, 'lycanroc-midnight'),
          }),
          level(25, {
            time_of_day: 'day',
            evolved_pokemon_form: form(745, 'lycanroc-midday'),
          }),
        ]),
      ],
    );
    expect(view(chain, 744).children[0].condition).toBe('Nivel 25, de día');
    expect(view(chain, 745).children[0].condition).toBe('Nivel 25, de día');
  });

  it('S9.8: an unreachable regional line or an absent species falls back to base', () => {
    expect(view(MEOWTH, 53, 'persian-hisui', 10999).pokemonId).toBe(52);
    expect(flatten(view(MEOWTH, 999)).some((n) => n.current)).toBeFalse();
  });

  it('S9.9: single-node results explain why they are empty', () => {
    const subject = { speciesId: 222, pokemonId: 222, pokemonName: 'corsola' };
    expect(buildEvolutionTree(node(222, 'corsola'), subject)).toEqual({
      kind: 'none',
    });
    const corsola = node(
      222,
      'corsola',
      [],
      [
        node(864, 'cursola', [
          level(38, { required_pokemon_form: form(10332, 'corsola-galar') }),
        ]),
      ],
    );
    expect(buildEvolutionTree(corsola, subject)).toEqual({
      kind: 'regional-only',
    });
    expect(
      buildEvolutionTree(corsola, {
        speciesId: 222,
        pokemonId: 10999,
        pokemonName: 'corsola-hisui',
      }),
    ).toEqual({
      kind: 'none',
    });
  });

  it('S9.10: non-default details are used only when no default exists', () => {
    const old = level(10, { is_default: false });
    expect(
      view(node(1, 'a', [], [node(2, 'b', [old])]), 1).children[0].condition,
    ).toBe('Nivel 10');
    expect(
      view(node(1, 'a', [], [node(2, 'b', [old, level(20)])]), 1).children[0]
        .condition,
    ).toBe('Nivel 20');
  });

  it('S9.10: children without details stay on the base line and species never repeat', () => {
    const chain = node(
      1,
      'a',
      [],
      [node(2, 'b', [], [node(3, 'c', [level(5)])]), node(2, 'b')],
    );
    expect(flatten(view(chain, 3)).map((n) => n.condition)).toEqual([
      null,
      'Condición no disponible',
      'Nivel 5',
    ]);
  });

  it('S9.10: every trigger has its wording', () => {
    const cases: Array<[EvolutionDetail, string]> = [
      [{ trigger: 'level-up' }, 'Subir de nivel'],
      [{ trigger: 'in-battle-level-up', min_level: 30 }, 'Nivel 30 en combate'],
      [{ trigger: 'in-battle-level-up' }, 'Subir de nivel en combate'],
      [{ trigger: 'trade' }, 'Intercambio'],
      [{ trigger: 'use-item', item: 'moon-stone' }, 'Usar Piedra Lunar'],
      [{ trigger: 'use-item' }, 'Usar un objeto'],
      [{ trigger: 'shed' }, 'Espacio libre en el equipo y una Poké Ball'],
      [{ trigger: 'spin' }, 'Girar'],
      [
        { trigger: 'three-critical-hits' },
        'Asestar 3 golpes críticos en un combate',
      ],
      [{ trigger: 'take-damage', min_damage_taken: 49 }, 'Recibir 49 de daño'],
      [{ trigger: 'take-damage' }, 'Recibir daño'],
      [
        { trigger: 'recoil-damage', min_damage_taken: 294 },
        'Recibir 294 de daño de retroceso',
      ],
      [
        { trigger: 'use-move', used_move: 'rage-fist', min_move_count: 20 },
        'Usar Rage fist 20 veces',
      ],
      [{ trigger: 'use-move' }, 'Usar un movimiento'],
      [
        {
          trigger: 'agile-style-move',
          used_move: 'psyshield-bash',
          min_move_count: 20,
        },
        'Usar Psyshield bash 20 veces en estilo rápido',
      ],
      [
        {
          trigger: 'strong-style-move',
          used_move: 'barb-barrage',
          min_move_count: 20,
        },
        'Usar Barb barrage 20 veces en estilo fuerte',
      ],
      [{ trigger: 'three-defeated-bisharp' }, 'Derrotar a 3 Bisharp'],
      [{ trigger: 'gimmighoul-coins' }, 'Reunir 999 monedas de Gimmighoul'],
      [{ trigger: 'meltan-candies' }, 'Reunir 400 caramelos de Meltan'],
      [{ trigger: 'tower-of-darkness' }, 'Torre de las Sombras'],
      [{ trigger: 'tower-of-waters' }, 'Torre de las Aguas'],
      [{ trigger: 'unclassified' }, 'Condición especial'],
    ];
    for (const [detail, expected] of cases) {
      expect(describeEvolution(detail)).toBe(expected);
    }
  });

  it('S9.10: modifiers follow the agreed order', () => {
    expect(
      describeEvolution({
        trigger: 'trade',
        min_level: 20,
        held_item: 'metal-coat',
        min_happiness: 160,
        min_affection: 2,
        min_beauty: 170,
        known_move: 'mimic',
        known_move_type: 'fairy',
        time_of_day: 'dusk',
        gender: 2,
        relative_physical_stats: 0,
        location: 'eterna-forest',
        region: 'galar',
        party_species: 'remoraid',
        party_type: 'dark',
        trade_species: 'shelmet',
        needs_overworld_rain: true,
        turn_upside_down: true,
        needs_multiplayer: true,
        near_special_rock: true,
        min_steps: 1000,
      }),
    ).toBe(
      [
        'Intercambio',
        'nivel 20',
        'llevando Revest. Metálico',
        'amistad alta',
        'afecto alto',
        'belleza alta',
        'conociendo Mimic',
        'conociendo un movimiento de tipo Hada',
        'al atardecer',
        'solo macho',
        'Ataque igual a Defensa',
        'en Eterna forest',
        'en Galar',
        'con Remoraid en el equipo',
        'con un Pokémon de tipo Siniestro en el equipo',
        'por Shelmet',
        'con lluvia',
        'con la consola boca abajo',
        'en multijugador',
        'cerca de una roca especial',
        'tras 1000 pasos',
      ].join(', '),
    );
    expect(describeEvolution({ time_of_day: 'full-moon' })).toBe(
      'con luna llena',
    );
  });

  it('S9.10: a detail without usable parts says so', () => {
    expect(
      describeEvolution({
        trigger: null,
        time_of_day: '',
        relative_physical_stats: null,
      }),
    ).toBe('Condición no disponible');
  });
});
