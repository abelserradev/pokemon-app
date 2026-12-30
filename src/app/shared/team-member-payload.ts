import { HELD_ITEM_MAX_LENGTH } from './held-items';
import {
  PokemonTeam,
  PokemonTeamMemberCreate,
  PokemonTeamMemberResponse,
} from './interfaces';
import { NATURE_MAX_LENGTH } from './natures';

export const MAX_TEAM_MEMBERS = 6;

/** Every field is required: PUT /teams/{id} recreates members and drops omitted ones. */
export type TeamMemberPayload = {
  [K in keyof PokemonTeamMemberCreate]-?: Exclude<
    PokemonTeamMemberCreate[K],
    undefined
  >;
};

export type TeamMemberTarget = Pick<
  PokemonTeamMemberResponse,
  'id' | 'position' | 'pokemon_id'
>;

export interface LoadoutPatch {
  nature?: string | null;
  held_item?: string | null;
}

const PATCH_LIMITS: ReadonlyArray<[keyof LoadoutPatch, number]> = [
  ['nature', NATURE_MAX_LENGTH],
  ['held_item', HELD_ITEM_MAX_LENGTH],
];

/** The server copy of the team no longer matches the member being edited. */
export class TeamChangedError extends Error {
  constructor() {
    super('The team changed on the server');
    this.name = 'TeamChangedError';
  }
}

// `??` keeps empty strings and zeros; `||` would silently turn them into null.
export function toMemberPayload(
  member: PokemonTeamMemberResponse,
): TeamMemberPayload {
  return {
    pokemon_id: member.pokemon_id,
    pokemon_name: member.pokemon_name,
    pokemon_sprite: member.pokemon_sprite ?? null,
    pokemon_artwork: member.pokemon_artwork ?? null,
    pokemon_types: member.pokemon_types ? [...member.pokemon_types] : null,
    nickname: member.nickname ?? null,
    level: member.level,
    selected_ability: member.selected_ability ?? null,
    position: member.position,
    move_1: member.move_1 ?? null,
    move_2: member.move_2 ?? null,
    move_3: member.move_3 ?? null,
    move_4: member.move_4 ?? null,
    held_item: member.held_item ?? null,
    nature: member.nature ?? null,
    // EVs and IVs travel with the backend keys (special-attack), untouched.
    evs: member.evs ? { ...member.evs } : null,
    ivs: member.ivs ? { ...member.ivs } : null,
  };
}

/**
 * Copies only the editable keys present in the patch. Returns null when a
 * value would not fit its column, which MySQL reports as a 500 on commit.
 */
export function sanitizeLoadoutPatch(patch: LoadoutPatch): LoadoutPatch | null {
  const clean: LoadoutPatch = {};
  for (const [field, maxLength] of PATCH_LIMITS) {
    const value = patch[field];
    if (value === undefined) {
      continue;
    }
    if (
      value !== null &&
      (typeof value !== 'string' || value.length > maxLength)
    ) {
      return null;
    }
    clean[field] = value;
  }
  return clean;
}

/** Member ids change on every PUT, so the slot is the stable identity. */
export function isSameSlot(
  a: Pick<TeamMemberTarget, 'position' | 'pokemon_id'>,
  b: Pick<TeamMemberTarget, 'position' | 'pokemon_id'>,
): boolean {
  return a.position === b.position && a.pokemon_id === b.pokemon_id;
}

/**
 * Builds the full member list for PUT /teams/{id}. Throws TeamChangedError
 * when the target is gone: another session may have recreated the members,
 * and SQLite can reuse an id for a different one.
 */
export function buildLoadoutUpdate(
  members: readonly PokemonTeamMemberResponse[] | null | undefined,
  target: TeamMemberTarget,
  patch: LoadoutPatch,
): TeamMemberPayload[] {
  if (
    !Array.isArray(members) ||
    members.length < 1 ||
    members.length > MAX_TEAM_MEMBERS
  ) {
    throw new TeamChangedError();
  }
  const matches = members.filter(
    (member) => member.id === target.id && isSameSlot(member, target),
  );
  if (matches.length !== 1) {
    throw new TeamChangedError();
  }
  return members.map((member) =>
    member === matches[0]
      ? { ...toMemberPayload(member), ...patch }
      : toMemberPayload(member),
  );
}

/**
 * The PUT outcome was unknown. `team` is the fresh server copy when the
 * change was not applied, or null when that copy could not be read.
 */
export class LoadoutUnconfirmedError extends Error {
  constructor(readonly team: PokemonTeam | null) {
    super('The loadout update could not be confirmed');
    this.name = 'LoadoutUnconfirmedError';
  }
}

/** Whether the member in the target slot already holds every patched value. */
export function hasLoadout(
  members: readonly PokemonTeamMemberResponse[],
  target: TeamMemberTarget,
  patch: LoadoutPatch,
): boolean {
  const matches = members.filter((member) => isSameSlot(member, target));
  return (
    matches.length === 1 &&
    PATCH_LIMITS.every(
      ([field]) =>
        patch[field] === undefined ||
        (matches[0][field] ?? null) === patch[field],
    )
  );
}
