import { Pokemon } from '../models/pokemon.model';

// Subset of real PokeAPI responses (meta 8ad6465). Ids, names and relations are
// the published ones; long lists such as moves and flavor texts are trimmed.

export const POKEAPI = 'https://pokeapi.co/api/v2';
export const SPRITES =
  'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon';

export interface Ref {
  name: string;
  url: string;
}

export interface TriggerCondition {
  trigger: string;
  name?: string;
  url?: string;
  base_form?: Ref;
}

export interface PokemonFixture extends Pokemon {
  is_default?: boolean;
  species?: Ref;
  forms?: Ref[];
}

export interface SpeciesFixture {
  id: number;
  name: string;
  is_baby: boolean;
  evolves_from_species: Ref | null;
  evolution_chain: { url: string } | null;
  varieties: Array<{ is_default: boolean; pokemon: Ref }>;
}

export interface EvolutionDetailFixture {
  version_group: Ref;
  is_default: boolean;
  trigger: Ref | null;
  item: Ref | null;
  held_item: Ref | null;
  known_move: Ref | null;
  known_move_type: Ref | null;
  location: Ref | null;
  party_species: Ref | null;
  party_type: Ref | null;
  trade_species: Ref | null;
  region: Ref | null;
  used_move: Ref | null;
  required_pokemon_form: Ref | null;
  evolved_pokemon_form: Ref | null;
  gender: number | null;
  min_level: number | null;
  min_happiness: number | null;
  min_beauty: number | null;
  min_affection: number | null;
  min_move_count: number | null;
  min_steps: number | null;
  min_damage_taken: number | null;
  relative_physical_stats: number | null;
  time_of_day: string;
  near_special_rock: boolean;
  needs_multiplayer: boolean;
  needs_overworld_rain: boolean;
  turn_upside_down: boolean;
  allowed_natures: Ref[] | null;
  condition_expression: {
    expression: string;
    percentage_chance: number | null;
    variables: Ref[];
  } | null;
}

export interface ChainNodeFixture {
  is_baby: boolean;
  species: Ref;
  evolution_details: EvolutionDetailFixture[];
  evolves_to: ChainNodeFixture[];
}

export interface ChainFixture {
  id: number;
  baby_trigger_item: Ref | null;
  chain: ChainNodeFixture;
}

export interface FormFixture {
  id: number;
  name: string;
  order: number;
  form_order: number;
  is_default: boolean;
  is_battle_only: boolean;
  is_mega: boolean;
  form_name: string;
  pokemon: Ref;
  version_group: Ref;
  types: TypeSlot[];
  names: LocalizedName[];
  form_names: LocalizedName[];
  trigger_conditions: TriggerCondition[];
}

export type DamageRelations = Record<
  | 'double_damage_from'
  | 'half_damage_from'
  | 'no_damage_from'
  | 'double_damage_to'
  | 'half_damage_to'
  | 'no_damage_to',
  Ref[]
>;

export interface TypeFixture {
  id: number;
  name: string;
  damage_relations?: DamageRelations;
  past_damage_relations: Array<{
    generation: Ref;
    damage_relations: DamageRelations;
  }>;
  names: LocalizedName[];
  pokemon: Array<{ slot: number; pokemon: Ref }>;
  moves: Ref[];
}

interface TypeSlot {
  slot: number;
  type: Ref;
}

interface LocalizedName {
  name: string;
  language: Ref;
}

export interface PokeApiWorld {
  pokemon: PokemonFixture[];
  species: SpeciesFixture[];
  chains: ChainFixture[];
  forms: FormFixture[];
  types: TypeFixture[];
}

export function url(resource: string, id: number | string): string {
  return `${POKEAPI}/${resource}/${id}/`;
}

export function artwork(id: number): string {
  return `${SPRITES}/other/official-artwork/${id}.png`;
}

/** Expands the compact "name/id" notation used by the tables below. */
export function ref(resource: string, compact: string): Ref {
  const [name, id] = compact.split('/');
  return { name, url: url(resource, id) };
}

export function idOf(resource: { url: string }): number {
  return Number(resource.url.split('/').filter(Boolean).pop());
}

const words = (list: string): string[] => list.split(' ').filter(Boolean);

const spanish = (name: string): LocalizedName[] =>
  name ? [{ name, language: ref('language', 'es/7') }] : [];

type Relations = [string, string, string, string, string, string];

// [slug, es, [double, half, none from, double, half, none to], past generation?, past relations?]
const TYPES: Array<[string, string, Relations, string?, Relations?]> = [
  ['normal', 'Normal', ['fighting', '', 'ghost', '', 'rock steel', 'ghost']],
  [
    'fighting',
    'Lucha',
    [
      'flying psychic fairy',
      'rock bug dark',
      '',
      'normal rock steel ice dark',
      'flying poison bug psychic fairy',
      'ghost',
    ],
  ],
  [
    'flying',
    'Volador',
    [
      'rock electric ice',
      'fighting bug grass',
      'ground',
      'fighting bug grass',
      'rock steel electric',
      '',
    ],
  ],
  [
    'poison',
    'Veneno',
    [
      'ground psychic',
      'fighting poison bug grass fairy',
      '',
      'grass fairy',
      'poison ground rock ghost',
      'steel',
    ],
    'generation-i/1',
    [
      'ground psychic bug',
      'fighting poison grass',
      '',
      'grass bug',
      'poison ground rock ghost',
      '',
    ],
  ],
  [
    'ground',
    'Tierra',
    [
      'water grass ice',
      'poison rock',
      'electric',
      'poison rock steel fire electric',
      'bug grass',
      'flying',
    ],
  ],
  [
    'rock',
    'Roca',
    [
      'fighting ground steel water grass',
      'normal flying poison fire',
      '',
      'flying bug fire ice',
      'fighting ground steel',
      '',
    ],
  ],
  [
    'bug',
    'Bicho',
    [
      'flying rock fire',
      'fighting ground grass',
      '',
      'grass psychic dark',
      'fighting flying poison ghost steel fire fairy',
      '',
    ],
    'generation-i/1',
    [
      'flying rock fire poison',
      'fighting ground grass',
      '',
      'grass psychic poison',
      'fighting flying ghost fire',
      '',
    ],
  ],
  [
    'ghost',
    'Fantasma',
    [
      'ghost dark',
      'poison bug',
      'normal fighting',
      'ghost psychic',
      'dark',
      'normal',
    ],
    'generation-i/1',
    ['ghost', 'poison bug', 'normal fighting', 'ghost', '', 'normal psychic'],
  ],
  [
    'steel',
    'Acero',
    [
      'fighting ground fire',
      'normal flying rock bug steel grass psychic ice dragon fairy',
      'poison',
      'rock ice fairy',
      'steel fire water electric',
      '',
    ],
    'generation-v/5',
    [
      'fighting ground fire',
      'normal flying rock bug steel grass psychic ice dragon ghost dark',
      'poison',
      'rock ice',
      'steel fire water electric',
      '',
    ],
  ],
  [
    'fire',
    'Fuego',
    [
      'ground rock water',
      'bug steel fire grass ice fairy',
      '',
      'bug steel grass ice',
      'rock fire water dragon',
      '',
    ],
    'generation-i/1',
    [
      'ground rock water',
      'bug fire grass',
      '',
      'bug grass ice',
      'rock fire water dragon',
      '',
    ],
  ],
  [
    'water',
    'Agua',
    [
      'grass electric',
      'steel fire water ice',
      '',
      'ground rock fire',
      'water grass dragon',
      '',
    ],
  ],
  [
    'grass',
    'Planta',
    [
      'flying poison bug fire ice',
      'ground water grass electric',
      '',
      'ground rock water',
      'flying poison bug steel fire grass dragon',
      '',
    ],
  ],
  [
    'electric',
    'Eléctrico',
    [
      'ground',
      'flying steel electric',
      '',
      'flying water',
      'grass electric dragon',
      'ground',
    ],
  ],
  [
    'psychic',
    'Psíquico',
    [
      'bug ghost dark',
      'fighting psychic',
      '',
      'fighting poison',
      'steel psychic',
      'dark',
    ],
    'generation-i/1',
    ['bug', 'fighting psychic', 'ghost', 'fighting poison', 'psychic', ''],
  ],
  [
    'ice',
    'Hielo',
    [
      'fighting rock steel fire',
      'ice',
      '',
      'flying ground grass dragon',
      'steel fire water ice',
      '',
    ],
    'generation-i/1',
    [
      'fighting rock fire',
      'ice',
      '',
      'flying ground grass dragon',
      'water ice',
      '',
    ],
  ],
  [
    'dragon',
    'Dragón',
    [
      'ice dragon fairy',
      'fire water grass electric',
      '',
      'dragon',
      'steel',
      'fairy',
    ],
  ],
  [
    'dark',
    'Siniestro',
    [
      'fighting bug fairy',
      'ghost dark',
      'psychic',
      'ghost psychic',
      'fighting dark fairy',
      '',
    ],
    'generation-v/5',
    [
      'fighting bug',
      'ghost dark',
      'psychic',
      'ghost psychic',
      'fighting dark steel',
      '',
    ],
  ],
  [
    'fairy',
    'Hada',
    [
      'poison steel',
      'fighting bug dark',
      'dragon',
      'fighting dragon dark',
      'poison steel fire',
      '',
    ],
  ],
];

const RELATION_KEYS: Array<keyof DamageRelations> = [
  'double_damage_from',
  'half_damage_from',
  'no_damage_from',
  'double_damage_to',
  'half_damage_to',
  'no_damage_to',
];

export function typeRef(slug: string): Ref {
  const index = TYPES.findIndex(([name]) => name === slug);
  // stellar lives outside the 18 battle types.
  return { name: slug, url: url('type', index < 0 ? 19 : index + 1) };
}

export function typeSlots(list: string): TypeSlot[] {
  return words(list).map((slug, i) => ({ slot: i + 1, type: typeRef(slug) }));
}

function relations(row: Relations): DamageRelations {
  return Object.fromEntries(
    RELATION_KEYS.map((key, i) => [key, words(row[i]).map(typeRef)]),
  ) as DamageRelations;
}

const DETAIL_RESOURCES: Partial<Record<keyof EvolutionDetailFixture, string>> =
  {
    version_group: 'version-group',
    trigger: 'evolution-trigger',
    item: 'item',
    held_item: 'item',
    known_move: 'move',
    used_move: 'move',
    known_move_type: 'type',
    party_type: 'type',
    location: 'location',
    party_species: 'pokemon-species',
    trade_species: 'pokemon-species',
    region: 'region',
    required_pokemon_form: 'pokemon-form',
    evolved_pokemon_form: 'pokemon-form',
    allowed_natures: 'nature',
  };

/** A full evolution detail with every field PokeAPI publishes. */
export function evolutionDetail(
  fields: Partial<EvolutionDetailFixture>,
): EvolutionDetailFixture {
  return {
    version_group: ref('version-group', 'scarlet-violet/25'),
    is_default: true,
    item: null,
    trigger: ref('evolution-trigger', 'level-up/1'),
    gender: null,
    held_item: null,
    known_move: null,
    known_move_type: null,
    location: null,
    min_level: null,
    min_happiness: null,
    min_beauty: null,
    min_affection: null,
    near_special_rock: false,
    needs_multiplayer: false,
    needs_overworld_rain: false,
    party_species: null,
    party_type: null,
    relative_physical_stats: null,
    time_of_day: '',
    trade_species: null,
    turn_upside_down: false,
    region: null,
    required_pokemon_form: null,
    evolved_pokemon_form: null,
    used_move: null,
    min_move_count: null,
    min_steps: null,
    min_damage_taken: null,
    allowed_natures: null,
    condition_expression: null,
    ...fields,
  };
}

function d(
  fields: Partial<Record<keyof EvolutionDetailFixture, unknown>>,
): EvolutionDetailFixture {
  const expanded = Object.entries(fields).map(([key, value]) => {
    const resource = DETAIL_RESOURCES[key as keyof EvolutionDetailFixture];
    if (!resource) {
      return [key, value];
    }
    return [
      key,
      Array.isArray(value)
        ? value.map((v: string) => ref(resource, v))
        : ref(resource, value as string),
    ];
  });
  return evolutionDetail(Object.fromEntries(expanded));
}

export function chainNode(
  species: string,
  details: EvolutionDetailFixture[] = [],
  children: ChainNodeFixture[] = [],
  isBaby = false,
): ChainNodeFixture {
  return {
    is_baby: isBaby,
    species: ref('pokemon-species', species),
    evolution_details: details,
    evolves_to: children,
  };
}

const n = chainNode;

function chains(): Array<[number, ChainNodeFixture]> {
  return [
    [
      2,
      n(
        'charmander/4',
        [],
        [
          n(
            'charmeleon/5',
            [
              d({
                version_group: 'red-blue/1',
                trigger: 'level-up/1',
                min_level: 16,
              }),
            ],
            [
              n('charizard/6', [
                d({
                  version_group: 'red-blue/1',
                  trigger: 'level-up/1',
                  min_level: 36,
                }),
              ]),
            ],
          ),
        ],
      ),
    ],
    [
      7,
      n(
        'rattata/19',
        [],
        [
          n('raticate/20', [
            d({
              version_group: 'red-blue/1',
              trigger: 'level-up/1',
              min_level: 20,
            }),
            d({
              version_group: 'sun-moon/17',
              trigger: 'level-up/1',
              min_level: 20,
              time_of_day: 'night',
              required_pokemon_form: 'rattata-alola/10193',
              evolved_pokemon_form: 'raticate-alola/10194',
            }),
          ]),
        ],
      ),
    ],
    [
      10,
      n(
        'pichu/172',
        [],
        [
          n(
            'pikachu/25',
            [
              d({
                version_group: 'gold-silver/3',
                trigger: 'level-up/1',
                min_happiness: 220,
              }),
            ],
            [
              n('raichu/26', [
                d({
                  version_group: 'red-blue/1',
                  item: 'thunder-stone/83',
                  trigger: 'use-item/3',
                  required_pokemon_form: 'pikachu/25',
                }),
                d({
                  version_group: 'sun-moon/17',
                  item: 'thunder-stone/83',
                  trigger: 'use-item/3',
                  region: 'alola/7',
                  required_pokemon_form: 'pikachu/25',
                  evolved_pokemon_form: 'raichu-alola/10202',
                }),
              ]),
            ],
          ),
        ],
        true,
      ),
    ],
    [
      15,
      n(
        'vulpix/37',
        [],
        [
          n('ninetales/38', [
            d({
              version_group: 'red-blue/1',
              item: 'fire-stone/82',
              trigger: 'use-item/3',
            }),
            d({
              version_group: 'sun-moon/17',
              item: 'ice-stone/885',
              trigger: 'use-item/3',
              required_pokemon_form: 'vulpix-alola/10205',
              evolved_pokemon_form: 'ninetales-alola/10206',
            }),
          ]),
        ],
      ),
    ],
    [
      22,
      n(
        'meowth/52',
        [],
        [
          n('persian/53', [
            d({
              version_group: 'red-blue/1',
              trigger: 'level-up/1',
              min_level: 28,
            }),
            d({
              version_group: 'sun-moon/17',
              trigger: 'level-up/1',
              min_happiness: 160,
              required_pokemon_form: 'meowth-alola/10209',
              evolved_pokemon_form: 'persian-alola/10210',
            }),
          ]),
          n('perrserker/863', [
            d({
              version_group: 'sword-shield/20',
              trigger: 'level-up/1',
              min_level: 28,
              required_pokemon_form: 'meowth-galar/10320',
            }),
          ]),
        ],
      ),
    ],
    [
      24,
      n(
        'mankey/56',
        [],
        [
          n(
            'primeape/57',
            [
              d({
                version_group: 'red-blue/1',
                trigger: 'level-up/1',
                min_level: 28,
              }),
            ],
            [
              n('annihilape/979', [
                d({
                  version_group: 'scarlet-violet/25',
                  trigger: 'use-move/14',
                  used_move: 'rage-fist/889',
                  min_move_count: 20,
                }),
              ]),
            ],
          ),
        ],
      ),
    ],
    [
      26,
      n(
        'poliwag/60',
        [],
        [
          n(
            'poliwhirl/61',
            [
              d({
                version_group: 'red-blue/1',
                trigger: 'level-up/1',
                min_level: 25,
              }),
            ],
            [
              n('poliwrath/62', [
                d({
                  version_group: 'red-blue/1',
                  item: 'water-stone/84',
                  trigger: 'use-item/3',
                }),
              ]),
              n('politoed/186', [
                d({
                  version_group: 'gold-silver/3',
                  trigger: 'trade/2',
                  held_item: 'kings-rock/198',
                }),
              ]),
            ],
          ),
        ],
      ),
    ],
    [
      47,
      n(
        'tyrogue/236',
        [],
        [
          n('hitmonlee/106', [
            d({
              version_group: 'gold-silver/3',
              trigger: 'level-up/1',
              min_level: 20,
              relative_physical_stats: 1,
            }),
          ]),
          n('hitmonchan/107', [
            d({
              version_group: 'gold-silver/3',
              trigger: 'level-up/1',
              min_level: 20,
              relative_physical_stats: -1,
            }),
          ]),
          n('hitmontop/237', [
            d({
              version_group: 'gold-silver/3',
              trigger: 'level-up/1',
              min_level: 20,
              relative_physical_stats: 0,
            }),
          ]),
        ],
        true,
      ),
    ],
    [
      57,
      n(
        'mime-jr/439',
        [],
        [
          n(
            'mr-mime/122',
            [
              d({
                version_group: 'diamond-pearl/8',
                trigger: 'level-up/1',
                known_move: 'mimic/102',
              }),
              d({
                version_group: 'sword-shield/20',
                trigger: 'level-up/1',
                known_move: 'mimic/102',
                region: 'galar/8',
                evolved_pokemon_form: 'mr-mime-galar/10327',
              }),
            ],
            [
              n('mr-rime/866', [
                d({
                  version_group: 'sword-shield/20',
                  trigger: 'level-up/1',
                  min_level: 42,
                  required_pokemon_form: 'mr-mime-galar/10327',
                }),
              ]),
            ],
          ),
        ],
        true,
      ),
    ],
    [63, n('tauros/128')],
    [
      67,
      n(
        'eevee/133',
        [],
        [
          n('vaporeon/134', [
            d({
              version_group: 'red-blue/1',
              item: 'water-stone/84',
              trigger: 'use-item/3',
              required_pokemon_form: 'eevee/133',
            }),
          ]),
          n('jolteon/135', [
            d({
              version_group: 'red-blue/1',
              item: 'thunder-stone/83',
              trigger: 'use-item/3',
              required_pokemon_form: 'eevee/133',
            }),
          ]),
          n('flareon/136', [
            d({
              version_group: 'red-blue/1',
              item: 'fire-stone/82',
              trigger: 'use-item/3',
              required_pokemon_form: 'eevee/133',
            }),
          ]),
          n('espeon/196', [
            d({
              version_group: 'gold-silver/3',
              trigger: 'level-up/1',
              min_happiness: 160,
              time_of_day: 'day',
              required_pokemon_form: 'eevee/133',
            }),
          ]),
          n('umbreon/197', [
            d({
              version_group: 'gold-silver/3',
              trigger: 'level-up/1',
              min_happiness: 160,
              time_of_day: 'night',
              required_pokemon_form: 'eevee/133',
            }),
          ]),
          n('leafeon/470', [
            d({
              version_group: 'diamond-pearl/8',
              is_default: false,
              trigger: 'level-up/1',
              location: 'eterna-forest/8',
              near_special_rock: true,
              required_pokemon_form: 'eevee/133',
            }),
            d({
              version_group: 'black-white/11',
              is_default: false,
              trigger: 'level-up/1',
              location: 'pinwheel-forest/375',
              near_special_rock: true,
              required_pokemon_form: 'eevee/133',
            }),
            d({
              version_group: 'x-y/15',
              is_default: false,
              trigger: 'level-up/1',
              location: 'kalos-route-20/650',
              near_special_rock: true,
              required_pokemon_form: 'eevee/133',
            }),
            d({
              version_group: 'sword-shield/20',
              item: 'leaf-stone/85',
              trigger: 'use-item/3',
              required_pokemon_form: 'eevee/133',
            }),
            d({
              version_group: 'brilliant-diamond-shining-pearl/23',
              is_default: false,
              item: 'leaf-stone/85',
              trigger: 'use-item/3',
              required_pokemon_form: 'eevee/133',
            }),
          ]),
          n('glaceon/471', [
            d({
              version_group: 'diamond-pearl/8',
              is_default: false,
              trigger: 'level-up/1',
              location: 'sinnoh-route-217/48',
              near_special_rock: true,
              required_pokemon_form: 'eevee/133',
            }),
            d({
              version_group: 'black-white/11',
              is_default: false,
              trigger: 'level-up/1',
              location: 'twist-mountain/380',
              near_special_rock: true,
              required_pokemon_form: 'eevee/133',
            }),
            d({
              version_group: 'x-y/15',
              is_default: false,
              trigger: 'level-up/1',
              location: 'frost-cavern/640',
              near_special_rock: true,
              required_pokemon_form: 'eevee/133',
            }),
            d({
              version_group: 'sword-shield/20',
              item: 'ice-stone/885',
              trigger: 'use-item/3',
              required_pokemon_form: 'eevee/133',
            }),
            d({
              version_group: 'brilliant-diamond-shining-pearl/23',
              is_default: false,
              item: 'ice-stone/885',
              trigger: 'use-item/3',
              required_pokemon_form: 'eevee/133',
            }),
          ]),
          n('sylveon/700', [
            d({
              version_group: 'x-y/15',
              is_default: false,
              trigger: 'level-up/1',
              known_move_type: 'fairy/18',
              min_affection: 2,
              required_pokemon_form: 'eevee/133',
            }),
            d({
              version_group: 'sword-shield/20',
              trigger: 'level-up/1',
              known_move_type: 'fairy/18',
              min_happiness: 160,
              required_pokemon_form: 'eevee/133',
            }),
          ]),
        ],
      ),
    ],
    [77, n('mewtwo/150')],
    [
      113,
      n(
        'corsola/222',
        [],
        [
          n('cursola/864', [
            d({
              version_group: 'sword-shield/20',
              trigger: 'level-up/1',
              min_level: 38,
              required_pokemon_form: 'corsola-galar/10332',
            }),
          ]),
        ],
      ),
    ],
    [
      144,
      n(
        'nincada/290',
        [],
        [
          n('ninjask/291', [
            d({
              version_group: 'ruby-sapphire/5',
              trigger: 'level-up/1',
              min_level: 20,
            }),
          ]),
          n('shedinja/292', [
            d({ version_group: 'ruby-sapphire/5', trigger: 'shed/4' }),
          ]),
        ],
      ),
    ],
    [198, n('kyogre/382')],
    [200, n('rayquaza/384')],
    [252, n('darkrai/491')],
    [
      280,
      n(
        'basculin/550',
        [],
        [
          n('basculegion/902', [
            d({
              version_group: 'legends-arceus/24',
              trigger: 'recoil-damage/13',
              gender: 2,
              required_pokemon_form: 'basculin-white-striped/10416',
              evolved_pokemon_form: 'basculegion-male/902',
              min_damage_taken: 294,
            }),
            d({
              version_group: 'legends-arceus/24',
              trigger: 'recoil-damage/13',
              gender: 1,
              required_pokemon_form: 'basculin-white-striped/10416',
              evolved_pokemon_form: 'basculegion-female/10417',
              min_damage_taken: 294,
            }),
          ]),
        ],
      ),
    ],
    [
      282,
      n(
        'darumaka/554',
        [],
        [
          n('darmanitan/555', [
            d({
              version_group: 'black-white/11',
              trigger: 'level-up/1',
              min_level: 35,
            }),
            d({
              version_group: 'sword-shield/20',
              item: 'ice-stone/885',
              trigger: 'use-item/3',
              required_pokemon_form: 'darumaka-galar/10335',
              evolved_pokemon_form: 'darmanitan-galar-standard/10336',
            }),
          ]),
        ],
      ),
    ],
    [
      291,
      n(
        'zorua/570',
        [],
        [
          n('zoroark/571', [
            d({
              version_group: 'black-white/11',
              trigger: 'level-up/1',
              min_level: 30,
            }),
            d({
              version_group: 'legends-arceus/24',
              trigger: 'level-up/1',
              min_level: 30,
              required_pokemon_form: 'zorua-hisui/10407',
              evolved_pokemon_form: 'zoroark-hisui/10408',
            }),
          ]),
        ],
      ),
    ],
    [
      352,
      n(
        'inkay/686',
        [],
        [
          n('malamar/687', [
            d({
              version_group: 'x-y/15',
              trigger: 'level-up/1',
              min_level: 30,
              turn_upside_down: true,
            }),
          ]),
        ],
      ),
    ],
    [
      383,
      n(
        'rockruff/744',
        [],
        [
          n('lycanroc/745', [
            d({
              version_group: 'sun-moon/17',
              trigger: 'level-up/1',
              min_level: 25,
              time_of_day: 'day',
              required_pokemon_form: 'rockruff/744',
              evolved_pokemon_form: 'lycanroc-midday/745',
            }),
            d({
              version_group: 'sun-moon/17',
              trigger: 'level-up/1',
              min_level: 25,
              time_of_day: 'night',
              required_pokemon_form: 'rockruff/744',
              evolved_pokemon_form: 'lycanroc-midnight/10228',
            }),
            d({
              version_group: 'sun-moon/17',
              trigger: 'level-up/1',
              min_level: 25,
              time_of_day: 'dusk',
              required_pokemon_form: 'rockruff-own-tempo/10310',
              evolved_pokemon_form: 'lycanroc-dusk/10311',
            }),
          ]),
        ],
      ),
    ],
    [
      446,
      n(
        'toxel/848',
        [],
        [
          n('toxtricity/849', [
            d({
              version_group: 'sword-shield/20',
              trigger: 'level-up/1',
              min_level: 30,
              evolved_pokemon_form: 'toxtricity-amped/849',
              allowed_natures: ['hardy/1', 'docile/7'],
            }),
            d({
              version_group: 'sword-shield/20',
              trigger: 'level-up/1',
              min_level: 30,
              evolved_pokemon_form: 'toxtricity-low-key/10343',
              allowed_natures: ['bold/2', 'modest/3'],
            }),
          ]),
        ],
        true,
      ),
    ],
    [
      490,
      n(
        'charcadet/935',
        [],
        [
          n('armarouge/936', [
            d({
              version_group: 'scarlet-violet/25',
              item: 'auspicious-armor/2045',
              trigger: 'use-item/3',
            }),
          ]),
          n('ceruledge/937', [
            d({
              version_group: 'scarlet-violet/25',
              item: 'malicious-armor/1677',
              trigger: 'use-item/3',
            }),
          ]),
        ],
      ),
    ],
  ];
}

// [species, chain, evolves from, varieties (default first)]
const SPECIES: Array<[string, number, string | null, string]> = [
  ['charmander/4', 2, null, 'charmander/4'],
  [
    'charizard/6',
    2,
    'charmeleon/5',
    'charizard/6 charizard-mega-x/10034 charizard-mega-y/10035 charizard-gmax/10196',
  ],
  [
    'raticate/20',
    7,
    'rattata/19',
    'raticate/20 raticate-alola/10092 raticate-totem-alola/10093',
  ],
  [
    'pikachu/25',
    10,
    'pichu/172',
    'pikachu/25 pikachu-rock-star/10080 pikachu-belle/10081 pikachu-pop-star/10082 pikachu-phd/10083 pikachu-libre/10084 pikachu-cosplay/10085 pikachu-original-cap/10094 pikachu-hoenn-cap/10095 pikachu-sinnoh-cap/10096 pikachu-unova-cap/10097 pikachu-kalos-cap/10098 pikachu-alola-cap/10099 pikachu-partner-cap/10148 pikachu-starter/10158 pikachu-world-cap/10160 pikachu-gmax/10199',
  ],
  [
    'raichu/26',
    10,
    'pikachu/25',
    'raichu/26 raichu-alola/10100 raichu-mega-x/10304 raichu-mega-y/10305',
  ],
  ['vulpix/37', 15, null, 'vulpix/37 vulpix-alola/10103'],
  [
    'meowth/52',
    22,
    null,
    'meowth/52 meowth-alola/10107 meowth-galar/10161 meowth-gmax/10200',
  ],
  ['poliwhirl/61', 26, 'poliwag/60', 'poliwhirl/61'],
  ['mr-mime/122', 57, 'mime-jr/439', 'mr-mime/122 mr-mime-galar/10168'],
  [
    'tauros/128',
    63,
    null,
    'tauros/128 tauros-paldea-combat-breed/10250 tauros-paldea-blaze-breed/10251 tauros-paldea-aqua-breed/10252',
  ],
  ['eevee/133', 67, null, 'eevee/133 eevee-starter/10159 eevee-gmax/10205'],
  [
    'mewtwo/150',
    77,
    null,
    'mewtwo/150 mewtwo-mega-x/10043 mewtwo-mega-y/10044',
  ],
  ['corsola/222', 113, null, 'corsola/222 corsola-galar/10173'],
  ['tyrogue/236', 47, null, 'tyrogue/236'],
  ['ninjask/291', 144, 'nincada/290', 'ninjask/291'],
  ['kyogre/382', 198, null, 'kyogre/382 kyogre-primal/10077'],
  ['rayquaza/384', 200, null, 'rayquaza/384 rayquaza-mega/10079'],
  ['darkrai/491', 252, null, 'darkrai/491 darkrai-mega/10312'],
  [
    'basculin/550',
    280,
    null,
    'basculin-red-striped/550 basculin-blue-striped/10016 basculin-white-striped/10247',
  ],
  [
    'darmanitan/555',
    282,
    'darumaka/554',
    'darmanitan-standard/555 darmanitan-zen/10017 darmanitan-galar-standard/10177 darmanitan-galar-zen/10178',
  ],
  ['zoroark/571', 291, 'zorua/570', 'zoroark/571 zoroark-hisui/10239'],
  ['malamar/687', 352, 'inkay/686', 'malamar/687 malamar-mega/10297'],
  ['rockruff/744', 383, null, 'rockruff/744 rockruff-own-tempo/10151'],
  [
    'toxtricity/849',
    446,
    'toxel/848',
    'toxtricity-amped/849 toxtricity-low-key/10184 toxtricity-amped-gmax/10219 toxtricity-low-key-gmax/10228',
  ],
  ['perrserker/863', 22, 'meowth/52', 'perrserker/863'],
  ['mr-rime/866', 57, 'mr-mime/122', 'mr-rime/866'],
  ['charcadet/935', 490, null, 'charcadet/935'],
  ['annihilape/979', 24, 'primeape/57', 'annihilape/979'],
];

// [pokemon, species, first form, types, abilities (* = hidden), base stats]
const POKEMON: Array<[string, string, string, string, string, string]> = [
  [
    'charmander/4',
    'charmander/4',
    'charmander/4',
    'fire',
    'blaze/66 solar-power/94*',
    '39 52 43 60 50 65',
  ],
  [
    'charizard/6',
    'charizard/6',
    'charizard/6',
    'fire flying',
    'blaze/66 solar-power/94*',
    '78 84 78 109 85 100',
  ],
  [
    'raticate/20',
    'raticate/20',
    'raticate/20',
    'normal',
    'run-away/50 guts/62 hustle/55*',
    '55 81 60 50 70 97',
  ],
  [
    'pikachu/25',
    'pikachu/25',
    'pikachu/25',
    'electric',
    'static/9 lightning-rod/31*',
    '35 55 40 50 50 90',
  ],
  [
    'raichu/26',
    'raichu/26',
    'raichu/26',
    'electric',
    'static/9 lightning-rod/31*',
    '60 90 55 90 80 110',
  ],
  [
    'vulpix/37',
    'vulpix/37',
    'vulpix/37',
    'fire',
    'flash-fire/18 drought/70*',
    '38 41 40 50 65 65',
  ],
  [
    'meowth/52',
    'meowth/52',
    'meowth/52',
    'normal',
    'pickup/53 technician/101 unnerve/127*',
    '40 45 35 40 40 90',
  ],
  [
    'poliwhirl/61',
    'poliwhirl/61',
    'poliwhirl/61',
    'water',
    'water-absorb/11 damp/6 swift-swim/33*',
    '65 65 65 50 50 90',
  ],
  [
    'mr-mime/122',
    'mr-mime/122',
    'mr-mime/122',
    'psychic fairy',
    'soundproof/43 filter/111 technician/101*',
    '40 45 65 100 120 90',
  ],
  [
    'tauros/128',
    'tauros/128',
    'tauros/128',
    'normal',
    'intimidate/22 anger-point/83 sheer-force/125*',
    '75 100 95 40 70 110',
  ],
  [
    'eevee/133',
    'eevee/133',
    'eevee/133',
    'normal',
    'run-away/50 adaptability/91 anticipation/107*',
    '55 55 50 45 65 55',
  ],
  [
    'mewtwo/150',
    'mewtwo/150',
    'mewtwo/150',
    'psychic',
    'pressure/46 unnerve/127*',
    '106 110 90 154 90 130',
  ],
  [
    'corsola/222',
    'corsola/222',
    'corsola/222',
    'water rock',
    'hustle/55 natural-cure/30 regenerator/144*',
    '65 55 95 65 95 35',
  ],
  [
    'tyrogue/236',
    'tyrogue/236',
    'tyrogue/236',
    'fighting',
    'guts/62 steadfast/80 vital-spirit/72*',
    '35 35 35 35 35 35',
  ],
  [
    'ninjask/291',
    'ninjask/291',
    'ninjask/291',
    'bug flying',
    'speed-boost/3 infiltrator/151*',
    '61 90 45 50 50 160',
  ],
  [
    'kyogre/382',
    'kyogre/382',
    'kyogre/382',
    'water',
    'drizzle/2',
    '100 100 90 150 140 90',
  ],
  [
    'malamar/687',
    'malamar/687',
    'malamar/687',
    'dark psychic',
    'contrary/126 suction-cups/21 infiltrator/151*',
    '86 92 88 68 75 73',
  ],
  [
    'rockruff/744',
    'rockruff/744',
    'rockruff/744',
    'rock',
    'keen-eye/51 vital-spirit/72 steadfast/80*',
    '45 65 40 30 40 60',
  ],
  [
    'perrserker/863',
    'perrserker/863',
    'perrserker/863',
    'steel',
    'battle-armor/4 tough-claws/181 steely-spirit/252*',
    '70 110 100 50 60 50',
  ],
  [
    'mr-rime/866',
    'mr-rime/866',
    'mr-rime/866',
    'ice psychic',
    'tangled-feet/77 screen-cleaner/251 ice-body/115*',
    '80 85 75 110 100 70',
  ],
  [
    'charcadet/935',
    'charcadet/935',
    'charcadet/935',
    'fire',
    'flash-fire/18 flame-body/49*',
    '40 50 40 50 40 35',
  ],
  [
    'annihilape/979',
    'annihilape/979',
    'annihilape/979',
    'fighting ghost',
    'vital-spirit/72 inner-focus/39 defiant/128*',
    '110 115 80 50 90 90',
  ],
  [
    'charizard-mega-x/10034',
    'charizard/6',
    'charizard-mega-x/10134',
    'fire dragon',
    'tough-claws/181',
    '78 130 111 130 85 100',
  ],
  [
    'mewtwo-mega-x/10043',
    'mewtwo/150',
    'mewtwo-mega-x/10143',
    'psychic fighting',
    'steadfast/80',
    '106 190 100 154 100 130',
  ],
  [
    'rayquaza-mega/10079',
    'rayquaza/384',
    'rayquaza-mega/10181',
    'dragon flying',
    'delta-stream/191',
    '105 180 100 180 100 115',
  ],
  [
    'pikachu-alola-cap/10099',
    'pikachu/25',
    'pikachu-alola-cap/10201',
    'electric',
    'static/9 lightning-rod/31*',
    '35 55 40 50 50 90',
  ],
  [
    'raichu-alola/10100',
    'raichu/26',
    'raichu-alola/10202',
    'electric psychic',
    'surge-surfer/207',
    '60 85 50 95 85 110',
  ],
  [
    'vulpix-alola/10103',
    'vulpix/37',
    'vulpix-alola/10205',
    'ice',
    'snow-cloak/81 snow-warning/117*',
    '38 41 40 50 65 65',
  ],
  [
    'meowth-galar/10161',
    'meowth/52',
    'meowth-galar/10320',
    'steel',
    'pickup/53 tough-claws/181 unnerve/127*',
    '50 65 55 40 40 40',
  ],
  [
    'darmanitan-galar-zen/10178',
    'darmanitan/555',
    'darmanitan-galar-zen/10337',
    'ice fire',
    'gorilla-tactics/255 zen-mode/161*',
    '105 160 55 30 55 135',
  ],
  [
    'meowth-gmax/10200',
    'meowth/52',
    'meowth-gmax/10369',
    'normal',
    'pickup/53 technician/101 unnerve/127*',
    '40 45 35 40 40 90',
  ],
  [
    'toxtricity-amped-gmax/10219',
    'toxtricity/849',
    'toxtricity-amped-gmax/10388',
    'electric poison',
    'punk-rock/244 plus/57 technician/101*',
    '75 98 70 114 70 75',
  ],
  [
    'zoroark-hisui/10239',
    'zoroark/571',
    'zoroark-hisui/10408',
    'normal ghost',
    'illusion/149',
    '55 100 60 125 60 110',
  ],
  [
    'basculin-white-striped/10247',
    'basculin/550',
    'basculin-white-striped/10416',
    'water',
    'rattled/155 adaptability/91 mold-breaker/104*',
    '70 92 65 80 55 98',
  ],
  [
    'darkrai-mega/10312',
    'darkrai/491',
    'darkrai-mega/10537',
    'dark',
    '',
    '70 120 130 165 130 85',
  ],
];

const STATS = [
  'hp',
  'attack',
  'defense',
  'special-attack',
  'special-defense',
  'speed',
];

function forms(): Array<
  [string, string, string, string, string, string, string, TriggerCondition[]?]
> {
  // [form, form_name, pokemon, version group, types, flags (m mega, b battle), es, triggers]
  return [
    [
      'charizard-mega-x/10134',
      'mega-x',
      'charizard-mega-x/10034',
      'x-y/15',
      'fire dragon',
      'mb',
      'Mega-Charizard X',
      [{ trigger: 'held-item', name: 'charizardite-x', url: url('item', 699) }],
    ],
    [
      'mewtwo-mega-x/10143',
      'mega-x',
      'mewtwo-mega-x/10043',
      'x-y/15',
      'psychic fighting',
      'mb',
      'Mega-Mewtwo X',
      [{ trigger: 'held-item', name: 'mewtwonite-x', url: url('item', 701) }],
    ],
    [
      'rayquaza-mega/10181',
      'mega',
      'rayquaza-mega/10079',
      'omega-ruby-alpha-sapphire/16',
      'dragon flying',
      'mb',
      'Mega-Rayquaza',
    ],
    [
      'rattata-alola/10193',
      'alola',
      'rattata-alola/10091',
      'sun-moon/17',
      'dark normal',
      '',
      'Forma de Alola',
    ],
    [
      'raticate-alola/10194',
      'alola',
      'raticate-alola/10092',
      'sun-moon/17',
      'dark normal',
      '',
      'Forma de Alola',
    ],
    [
      'pikachu-alola-cap/10201',
      'alola-cap',
      'pikachu-alola-cap/10099',
      'sun-moon/17',
      'electric',
      '',
      'Gorra Alola',
    ],
    [
      'raichu-alola/10202',
      'alola',
      'raichu-alola/10100',
      'sun-moon/17',
      'electric psychic',
      '',
      'Forma de Alola',
    ],
    [
      'vulpix-alola/10205',
      'alola',
      'vulpix-alola/10103',
      'sun-moon/17',
      'ice',
      '',
      'Forma de Alola',
    ],
    [
      'ninetales-alola/10206',
      'alola',
      'ninetales-alola/10104',
      'sun-moon/17',
      'ice fairy',
      '',
      'Forma de Alola',
    ],
    [
      'meowth-alola/10209',
      'alola',
      'meowth-alola/10107',
      'sun-moon/17',
      'dark',
      '',
      'Forma de Alola',
    ],
    [
      'persian-alola/10210',
      'alola',
      'persian-alola/10108',
      'sun-moon/17',
      'dark',
      '',
      'Forma de Alola',
    ],
    [
      'lycanroc-midnight/10228',
      'midnight',
      'lycanroc-midnight/10126',
      'sun-moon/17',
      'rock',
      '',
      'Forma Nocturna',
    ],
    [
      'rockruff-own-tempo/10310',
      'own-tempo',
      'rockruff-own-tempo/10151',
      'ultra-sun-ultra-moon/18',
      'rock',
      '',
      '',
    ],
    [
      'lycanroc-dusk/10311',
      'dusk',
      'lycanroc-dusk/10152',
      'ultra-sun-ultra-moon/18',
      'rock',
      '',
      'Forma Crepuscular',
    ],
    [
      'meowth-galar/10320',
      'galar',
      'meowth-galar/10161',
      'sword-shield/20',
      'steel',
      '',
      'Forma de Galar',
    ],
    [
      'mr-mime-galar/10327',
      'galar',
      'mr-mime-galar/10168',
      'sword-shield/20',
      'ice psychic',
      '',
      'Forma de Galar',
    ],
    [
      'corsola-galar/10332',
      'galar',
      'corsola-galar/10173',
      'sword-shield/20',
      'ghost',
      '',
      'Forma de Galar',
    ],
    [
      'darumaka-galar/10335',
      'galar',
      'darumaka-galar/10176',
      'sword-shield/20',
      'ice',
      '',
      'Forma de Galar',
    ],
    [
      'darmanitan-galar-standard/10336',
      'galar-standard',
      'darmanitan-galar-standard/10177',
      'sword-shield/20',
      'ice',
      '',
      'Forma de Galar',
    ],
    [
      'darmanitan-galar-zen/10337',
      'galar-zen',
      'darmanitan-galar-zen/10178',
      'sword-shield/20',
      'ice fire',
      'b',
      'Modo Daruma',
      [
        {
          trigger: 'ability',
          name: 'zen-mode',
          url: url('ability', 161),
          base_form: ref('pokemon-form', 'darmanitan-galar-standard/10336'),
        },
      ],
    ],
    [
      'toxtricity-low-key/10343',
      'low-key',
      'toxtricity-low-key/10184',
      'sword-shield/20',
      'electric poison',
      '',
      'Forma Grave',
    ],
    [
      'meowth-gmax/10369',
      'gmax',
      'meowth-gmax/10200',
      'sword-shield/20',
      'normal',
      'b',
      '',
      [{ trigger: 'gigantamax-factor' }],
    ],
    [
      'toxtricity-amped-gmax/10388',
      'gmax',
      'toxtricity-amped-gmax/10219',
      'sword-shield/20',
      'electric poison',
      'b',
      '',
      [
        {
          trigger: 'gigantamax-factor',
          base_form: ref('pokemon-form', 'toxtricity-amped/849'),
        },
      ],
    ],
    [
      'zorua-hisui/10407',
      'hisui',
      'zorua-hisui/10238',
      'legends-arceus/24',
      'normal ghost',
      '',
      '',
    ],
    [
      'zoroark-hisui/10408',
      'hisui',
      'zoroark-hisui/10239',
      'legends-arceus/24',
      'normal ghost',
      '',
      '',
    ],
    [
      'basculin-white-striped/10416',
      'white-striped',
      'basculin-white-striped/10247',
      'legends-arceus/24',
      'water',
      '',
      '',
    ],
    [
      'basculegion-female/10417',
      'female',
      'basculegion-female/10248',
      'legends-arceus/24',
      'water ghost',
      '',
      '',
    ],
    [
      'darkrai-mega/10537',
      'mega',
      'darkrai-mega/10312',
      'mega-dimension/31',
      'dark',
      'mb',
      '',
      [{ trigger: 'held-item', name: 'darkranite', url: url('item', 2242) }],
    ],
  ];
}

export function pokemonFixture(
  compact: string,
  options: {
    species?: string;
    form?: string;
    types?: string;
    abilities?: string;
    stats?: string;
  } = {},
): PokemonFixture {
  const self = ref('pokemon', compact);
  const id = idOf(self);
  const fixture: PokemonFixture = {
    id,
    name: self.name,
    height: 10,
    weight: 100,
    is_default: id < 10001,
    abilities: words(options.abilities ?? '').map((entry, i) => {
      const hidden = entry.endsWith('*');
      return {
        is_hidden: hidden,
        slot: hidden ? 3 : i + 1,
        ability: ref('ability', entry.replace('*', '')),
      };
    }),
    moves: [
      {
        move: ref('move', 'tackle/33'),
        version_group_details: [
          {
            level_learned_at: 1,
            move_learn_method: ref('move-learn-method', 'level-up/1'),
          },
        ],
      },
    ],
    sprites: {
      front_default: `${SPRITES}/${id}.png`,
      front_shiny: `${SPRITES}/shiny/${id}.png`,
      other: {
        'official-artwork': {
          front_default: artwork(id),
          front_shiny: `${SPRITES}/other/official-artwork/shiny/${id}.png`,
        },
      },
    },
    stats: words(options.stats ?? '50 50 50 50 50 50').map((value, i) => ({
      base_stat: Number(value),
      effort: 0,
      stat: { name: STATS[i], url: url('stat', i + 1) },
    })),
    types: typeSlots(options.types ?? 'normal'),
  };
  if (options.species) {
    fixture.species = ref('pokemon-species', options.species);
  }
  if (options.form) {
    fixture.forms = [ref('pokemon-form', options.form)];
  }
  return fixture;
}

/** A fresh copy per test, so overrides never leak between specs. */
export function pokeApiWorld(): PokeApiWorld {
  const pokemon = POKEMON.map(
    ([self, species, form, types, abilities, stats]) =>
      pokemonFixture(self, { species, form, types, abilities, stats }),
  );
  return {
    pokemon,
    species: SPECIES.map(([self, chain, from, varieties]) => {
      const { name, url: speciesUrl } = ref('pokemon-species', self);
      return {
        id: idOf({ url: speciesUrl }),
        name,
        is_baby: name === 'tyrogue',
        evolves_from_species: from ? ref('pokemon-species', from) : null,
        evolution_chain: { url: url('evolution-chain', chain) },
        varieties: words(varieties).map((v, i) => ({
          is_default: i === 0,
          pokemon: ref('pokemon', v),
        })),
      };
    }),
    chains: chains().map(([id, chain]) => ({
      id,
      baby_trigger_item: null,
      chain,
    })),
    forms: forms().map(
      ([self, formName, owner, group, types, flags, es, triggers = []]) => {
        const form = ref('pokemon-form', self);
        return {
          id: idOf(form),
          name: form.name,
          order: idOf(form),
          form_order: 2,
          is_default: true,
          is_battle_only: flags.includes('b'),
          is_mega: flags.includes('m'),
          form_name: formName,
          pokemon: ref('pokemon', owner),
          version_group: ref('version-group', group),
          types: typeSlots(types),
          names: [],
          form_names: spanish(es),
          trigger_conditions: triggers,
        };
      },
    ),
    types: TYPES.map(([slug, es, current, pastGroup, past], i) => ({
      id: i + 1,
      name: slug,
      damage_relations: relations(current),
      past_damage_relations:
        pastGroup && past
          ? [
              {
                generation: ref('generation', pastGroup),
                damage_relations: relations(past),
              },
            ]
          : [],
      names: spanish(es),
      pokemon: pokemon
        .filter((p) => p.types.some((t) => t.type.name === slug))
        .map((p) => ({
          slot: 1,
          pokemon: { name: p.name, url: url('pokemon', p.id) },
        })),
      moves: [],
    })),
  };
}
