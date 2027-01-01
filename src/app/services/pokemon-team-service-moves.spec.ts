import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PokemonTeamMemberResponse } from '../shared/interfaces';
import {
  Outcome,
  TEAMS_URL,
  divergentResponse,
  moves,
  movesOf,
  observe,
  openRequests,
  reject,
  respond,
  sentBody,
  setUpTestBed,
  takeRequest,
  tearDownTestBed,
  withoutMoves,
} from '../testing/active-team.fixtures';
import { TEAM_ID, asTeam, teamFixture } from '../testing/team.fixtures';
import { PokemonTeamsService } from './pokemon-team-service';

const MEMBER = teamFixture().team_members[0];
const MEMBER_URL = `${TEAMS_URL}/${TEAM_ID}/members/${MEMBER.id}`;
const MOVES_URL = `${MEMBER_URL}/moves`;
const SENT = { move_1: 'surf', move_2: 'rest' };
const SAVED = moves('surf', null, 'agility', 'iron-tail');

describe('PokemonTeamsService.updateTeamMemberMoves B1', () => {
  let http: HttpTestingController;
  let service: PokemonTeamsService;
  let member: PokemonTeamMemberResponse;

  beforeEach(() => {
    http = setUpTestBed();
    service = TestBed.inject(PokemonTeamsService);
    service.loadTeams().subscribe();
    respond(takeRequest(http, 'GET', TEAMS_URL), [teamFixture()]);
    member = service.currentTeams[0].team_members[0];
  });

  afterEach(() => tearDownTestBed(http));

  it('B1.3: sends only the given slots and emits the API response', () => {
    const outcome = save({ move_2: 'rest' });
    const req = takeRequest(http, 'PATCH', MOVES_URL);
    expect(sentBody(req)).toEqual({ move_2: 'rest' });

    respond(req, { ...MEMBER, ...SAVED });
    expect(outcome.values).toEqual([{ ...MEMBER, ...SAVED }]);
    expect(outcome.completed).toBeTrue();
  });

  it('B1.4: caches the moves of the response and emits once', () => {
    const emissions = observe(service.teams$);
    save();
    respond(takeRequest(http, 'PATCH', MOVES_URL), { ...MEMBER, ...SAVED });

    expect(movesOf(cached())).toEqual(SAVED);
    expect(emissions.values.length).toBe(2);
    expect(service.currentTeams[0].team_members.slice(1)).toEqual(
      asTeam(teamFixture()).team_members.slice(1),
    );
  });

  it('B1.6: copies only the moves and keeps the member reference', () => {
    save();
    respond(
      takeRequest(http, 'PATCH', MOVES_URL),
      divergentResponse(MEMBER, SAVED),
    );

    expect(cached()).toBe(member);
    expect(withoutMoves(member)).toEqual(withoutMoves(MEMBER));
    expect(movesOf(member)).toEqual(SAVED);
  });

  it('B1.7: leaves the cache untouched while waiting and after an error', () => {
    const emissions = observe(service.teams$);
    const outcome = save();
    expect(movesOf(cached())).toEqual(movesOf(MEMBER));

    reject(takeRequest(http, 'PATCH', MOVES_URL));
    expect(outcome.error).toBeDefined();
    expect(movesOf(cached())).toEqual(movesOf(MEMBER));
    expect(emissions.values.length).toBe(1);
  });

  it('B1.9: waits for an earlier write of the same team', () => {
    service.updateTeamMemberLevel(TEAM_ID, MEMBER.id, 80).subscribe();
    save();
    expect(openRequests(http, MOVES_URL)).toEqual([]);

    respond(takeRequest(http, 'PATCH', `${MEMBER_URL}/level`), {});
    const req = takeRequest(http, 'PATCH', MOVES_URL);
    expect(service.isTeamWriting(TEAM_ID)).toBeTrue();

    respond(req, { ...MEMBER, ...SAVED });
    expect(service.isTeamWriting(TEAM_ID)).toBeFalse();
  });

  it('B1.9: still answers when the team is not cached', () => {
    const outcome = observe(
      service.updateTeamMemberMoves(TEAM_ID + 1, MEMBER.id, SENT),
    );
    respond(
      takeRequest(
        http,
        'PATCH',
        `${TEAMS_URL}/${TEAM_ID + 1}/members/${MEMBER.id}/moves`,
      ),
      { ...MEMBER, ...SAVED },
    );
    expect(outcome.completed).toBeTrue();
    expect(movesOf(cached())).toEqual(movesOf(MEMBER));
  });

  function save(body: Partial<typeof SENT> = SENT): Outcome<unknown> {
    return observe<unknown>(
      service.updateTeamMemberMoves(TEAM_ID, MEMBER.id, body),
    );
  }

  function cached(): PokemonTeamMemberResponse {
    return service.currentTeams[0].team_members[0];
  }
});
