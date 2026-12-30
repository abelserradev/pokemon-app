import { PokemonTeam } from '../shared/interfaces';
import { SPRITES, artwork } from './pokeapi.fixtures';

type Stats = Record<string, number>;

/** The 17 fields accepted by PokemonTeamMemberCreate. */
export interface MemberPayload {
  pokemon_id: number;
  pokemon_name: string;
  pokemon_sprite: string | null;
  pokemon_artwork: string | null;
  pokemon_types: string[] | null;
  nickname: string | null;
  level: number;
  selected_ability: string | null;
  position: number;
  move_1: string | null;
  move_2: string | null;
  move_3: string | null;
  move_4: string | null;
  held_item: string | null;
  nature: string | null;
  evs: Stats | null;
  ivs: Stats | null;
}

export interface MemberResponse extends MemberPayload {
  id: number;
  team_id: number;
  added_at: string;
  sprites: Record<string, string> | null;
  card_presentation: {
    sprite_url: string | null;
    artwork_url: string | null;
    types: string[];
    foil: string;
  };
}

export interface TeamResponse {
  id: number;
  user_id: number;
  team_name: string;
  description: string | null;
  is_favorite: boolean;
  team_members: MemberResponse[];
  created_at: string;
  updated_at: string | null;
}

export const TEAM_ID = 7;

export const MEMBER_FIELDS: Array<keyof MemberPayload> = [
  'pokemon_id',
  'pokemon_name',
  'pokemon_sprite',
  'pokemon_artwork',
  'pokemon_types',
  'nickname',
  'level',
  'selected_ability',
  'position',
  'move_1',
  'move_2',
  'move_3',
  'move_4',
  'held_item',
  'nature',
  'evs',
  'ivs',
];

export function payloadOf(member: MemberPayload): MemberPayload {
  return structuredClone(
    Object.fromEntries(MEMBER_FIELDS.map((f) => [f, member[f]])),
  ) as unknown as MemberPayload;
}

function stats(overrides: Partial<Stats>, base = 0): Stats {
  return {
    hp: base,
    attack: base,
    defense: base,
    'special-attack': base,
    'special-defense': base,
    speed: base,
    ...(overrides as Stats),
  };
}

/** Adds the response-only fields the way the backend derives them. */
export function memberResponse(
  payload: MemberPayload,
  id: number,
  addedAt = '2026-12-01T10:00:00',
): MemberResponse {
  const sprite = payload.pokemon_sprite;
  return {
    id,
    team_id: TEAM_ID,
    ...payloadOf(payload),
    added_at: addedAt,
    sprites: sprite
      ? {
          front_default: sprite,
          back_default: sprite,
          front_shiny: sprite,
          back_shiny: sprite,
        }
      : null,
    card_presentation: {
      sprite_url: sprite,
      artwork_url: payload.pokemon_artwork,
      types: payload.pokemon_types ?? [],
      foil: 'holo',
    },
  };
}

export function memberPayload(
  overrides: Partial<MemberPayload> = {},
): MemberPayload {
  const id = overrides.pokemon_id ?? 25;
  return {
    pokemon_id: id,
    pokemon_name: 'pikachu',
    pokemon_sprite: `${SPRITES}/${id}.png`,
    pokemon_artwork: artwork(id),
    pokemon_types: ['electric'],
    nickname: null,
    level: 50,
    selected_ability: null,
    position: 1,
    move_1: null,
    move_2: null,
    move_3: null,
    move_4: null,
    held_item: null,
    nature: null,
    evs: null,
    ivs: null,
    ...overrides,
  };
}

/**
 * Two Pikachu share pokemon_id; positions have gaps and arrive out of order,
 * as the backend does not guarantee ordering.
 */
export function teamFixture(
  overrides: Array<Partial<MemberPayload>> = [],
): TeamResponse {
  const members: Array<Partial<MemberPayload>> = [
    {
      position: 2,
      nickname: 'Chispa',
      level: 73,
      selected_ability: 'static',
      move_1: 'thunderbolt',
      move_2: 'volt-switch',
      move_4: 'protect',
      held_item: 'light-ball',
      nature: 'timid',
      evs: stats({ hp: 4, 'special-attack': 252, speed: 252 }),
      ivs: stats({ attack: 0 }, 31),
    },
    {
      position: 5,
      nickname: 'Rayo',
      level: 100,
      move_1: 'quick-attack',
      move_3: '',
      selected_ability: '',
      pokemon_artwork: null,
      evs: stats({}),
    },
    {
      pokemon_id: 6,
      pokemon_name: 'charizard',
      pokemon_types: ['fire', 'flying'],
      position: 3,
      nickname: '',
      level: 88,
      selected_ability: 'blaze',
      held_item: 'heavy-duty-boots',
      nature: 'modest',
      ivs: stats({}, 31),
    },
  ];
  return {
    id: TEAM_ID,
    user_id: 3,
    team_name: 'Equipo Trueno',
    description: 'Equipo de pruebas',
    is_favorite: true,
    team_members: members.map((m, i) =>
      memberResponse(memberPayload({ ...m, ...overrides[i] }), 100 + i),
    ),
    created_at: '2026-12-01T10:00:00',
    updated_at: '2026-12-02T10:00:00',
  };
}

/** PUT deletes every member and recreates them with new ids. */
export function recreatedTeam(
  team: TeamResponse,
  members: MemberPayload[],
): TeamResponse {
  return {
    ...team,
    team_members: members.map((m, i) =>
      memberResponse(m, 200 + i, '2026-12-30T10:00:00'),
    ),
  };
}

// The frontend types predate nullable fields in the real response.
export function asTeam(team: TeamResponse): PokemonTeam {
  return structuredClone(team) as unknown as PokemonTeam;
}

export const NATURE_OPTIONS: Array<[string, string]> = [
  ['hasty', 'Activa (+Velocidad, −Defensa)'],
  ['mild', 'Afable (+At. Esp., −Defensa)'],
  ['impish', 'Agitada (+Defensa, −At. Esp.)'],
  ['jolly', 'Alegre (+Velocidad, −At. Esp.)'],
  ['rash', 'Alocada (+At. Esp., −Def. Esp.)'],
  ['gentle', 'Amable (+Def. Esp., −Defensa)'],
  ['brave', 'Audaz (+Ataque, −Velocidad)'],
  ['careful', 'Cauta (+Def. Esp., −At. Esp.)'],
  ['docile', 'Dócil (neutra)'],
  ['adamant', 'Firme (+Ataque, −At. Esp.)'],
  ['lax', 'Floja (+Defensa, −Def. Esp.)'],
  ['hardy', 'Fuerte (neutra)'],
  ['sassy', 'Grosera (+Def. Esp., −Velocidad)'],
  ['lonely', 'Huraña (+Ataque, −Defensa)'],
  ['naive', 'Ingenua (+Velocidad, −Def. Esp.)'],
  ['quiet', 'Mansa (+At. Esp., −Velocidad)'],
  ['timid', 'Miedosa (+Velocidad, −Ataque)'],
  ['modest', 'Modesta (+At. Esp., −Ataque)'],
  ['bold', 'Osada (+Defensa, −Ataque)'],
  ['naughty', 'Pícara (+Ataque, −Def. Esp.)'],
  ['relaxed', 'Plácida (+Defensa, −Velocidad)'],
  ['quirky', 'Rara (neutra)'],
  ['calm', 'Serena (+Def. Esp., −Ataque)'],
  ['serious', 'Seria (neutra)'],
  ['bashful', 'Tímida (neutra)'],
];
