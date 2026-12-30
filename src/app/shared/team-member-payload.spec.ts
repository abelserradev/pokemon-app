import {
  MEMBER_FIELDS,
  asTeam,
  memberPayload,
  memberResponse,
  payloadOf,
  teamFixture,
} from '../testing/team.fixtures';
import { PokemonTeamMemberResponse } from './interfaces';
import {
  LoadoutPatch,
  TeamChangedError,
  buildLoadoutUpdate,
  hasLoadout,
  sanitizeLoadoutPatch,
  toMemberPayload,
} from './team-member-payload';

describe('team-member-payload', () => {
  const members = (): PokemonTeamMemberResponse[] =>
    asTeam(teamFixture()).team_members;
  const target = { id: 101, position: 5, pokemon_id: 25 };

  it('S13.4: copies exactly the 17 writable fields', () => {
    for (const member of teamFixture().team_members) {
      const payload = toMemberPayload(
        member as unknown as PokemonTeamMemberResponse,
      );
      expect(Object.keys(payload).sort()).toEqual([...MEMBER_FIELDS].sort());
      expect(payload).toEqual(payloadOf(member));
    }
  });

  it('S13.4: missing optional fields become null', () => {
    const payload = toMemberPayload({
      id: 1,
      team_id: 7,
      pokemon_id: 25,
      pokemon_name: 'pikachu',
      level: 10,
      position: 1,
      added_at: '',
    });
    expect(payload).toEqual({
      ...memberPayload({
        pokemon_sprite: null,
        pokemon_artwork: null,
        pokemon_types: null,
      }),
      level: 10,
    });
  });

  it('S13.4: the payload shares no mutable state with the response', () => {
    const [member] = members();
    const payload = toMemberPayload(member);
    payload.evs!['hp'] = 0;
    payload.ivs!['hp'] = 0;
    payload.pokemon_types!.push('fire');
    expect(member).toEqual(members()[0]);
  });

  it('S13.5: applies only the given keys to the target member', () => {
    const expected = teamFixture().team_members.map(payloadOf);
    expected[1].nature = 'jolly';
    expect(buildLoadoutUpdate(members(), target, { nature: 'jolly' })).toEqual(
      expected,
    );
  });

  it('S13.9: refuses when the target or the team size is not valid', () => {
    const patch = { nature: 'jolly' };
    const tooMany = [
      ...members(),
      ...[0, 1, 2, 3].map(
        (i) =>
          memberResponse(
            memberPayload({ position: 10 + i }),
            300 + i,
          ) as unknown as PokemonTeamMemberResponse,
      ),
    ];
    for (const list of [[], tooMany, null, undefined]) {
      expect(() => buildLoadoutUpdate(list, target, patch)).toThrowError(
        TeamChangedError,
      );
    }
    for (const other of [
      { ...target, id: 999 },
      { ...target, position: 2 },
      { ...target, pokemon_id: 6 },
    ]) {
      expect(() => buildLoadoutUpdate(members(), other, patch)).toThrowError(
        TeamChangedError,
      );
    }
  });

  it('S13.4: sanitize keeps only present editable keys', () => {
    const patch = {
      nature: null,
      held_item: undefined,
      level: 1,
    } as LoadoutPatch;
    expect(sanitizeLoadoutPatch(patch)).toEqual({ nature: null });
  });

  it('S13.12: sanitize enforces the column lengths', () => {
    const limit = { nature: 'a'.repeat(50), held_item: 'b'.repeat(100) };
    expect(sanitizeLoadoutPatch(limit)).toEqual(limit);
    expect(sanitizeLoadoutPatch({ nature: 'a'.repeat(51) })).toBeNull();
    expect(sanitizeLoadoutPatch({ held_item: 'b'.repeat(101) })).toBeNull();
    expect(
      sanitizeLoadoutPatch({ nature: 5 } as unknown as LoadoutPatch),
    ).toBeNull();
  });
});

describe('hasLoadout', () => {
  it('S13.8: matches only when the slot holds every patched value', () => {
    const members = asTeam(teamFixture()).team_members;
    const slot = { id: 999, position: 2, pokemon_id: 25 };
    expect(hasLoadout(members, slot, { nature: 'timid' })).toBeTrue();
    expect(
      hasLoadout(members, slot, { nature: 'timid', held_item: null }),
    ).toBeFalse();
    expect(
      hasLoadout(members, { ...slot, position: 9 }, { nature: 'timid' }),
    ).toBeFalse();
  });
});
