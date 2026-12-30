import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { PokemonTeam } from '../shared/interfaces';
import {
  LoadoutUnconfirmedError,
  TeamChangedError,
} from '../shared/team-member-payload';
import {
  TEAM_ID,
  asTeam,
  TeamResponse,
  payloadOf,
  recreatedTeam,
  teamFixture,
} from '../testing/team.fixtures';
import {
  PokemonTeamsService,
  TEAM_READ_TIMEOUT_MS,
  TEAM_WRITE_TIMEOUT_MS,
} from './pokemon-team-service';

const TEAMS_URL = `${environment.apiUrl}/pokemon/teams`;
const TEAM_URL = `${TEAMS_URL}/${TEAM_ID}`;
const TARGET = { id: 100, position: 2, pokemon_id: 25 };

describe('PokemonTeamsService.updateTeamMemberLoadout', () => {
  let service: PokemonTeamsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PokemonTeamsService);
    http = TestBed.inject(HttpTestingController);
    service.loadTeams().subscribe();
    http.expectOne(TEAMS_URL).flush([teamFixture()]);
  });

  afterEach(() => http.verify());

  function run(): { result?: PokemonTeam; error?: unknown } {
    const outcome: { result?: PokemonTeam; error?: unknown } = {};
    service
      .updateTeamMemberLoadout(TEAM_ID, TARGET, { nature: null })
      .subscribe({
        next: (team) => (outcome.result = team),
        error: (err) => (outcome.error = err),
      });
    return outcome;
  }

  function answer(method: string, body: object): unknown {
    const req = http.expectOne({ method, url: TEAM_URL });
    req.flush(body);
    return req.request.body;
  }

  it('S13.3: sends the full list and refreshes the cached team', () => {
    const outcome = run();
    const fresh = teamFixture();
    answer('GET', fresh);
    const expected = fresh.team_members.map(payloadOf);
    expected[0].nature = null;
    const updated = recreatedTeam(fresh, expected);

    expect(answer('PUT', updated)).toEqual({ team_members: expected });
    expect(outcome.result).toEqual(updated as unknown as PokemonTeam);
    expect(service.currentTeams[0]).toEqual(updated as unknown as PokemonTeam);
  });

  it('S13.4: changes made to the patch after the call are ignored', () => {
    const patch = { nature: 'jolly' };
    const request = service.updateTeamMemberLoadout(TEAM_ID, TARGET, patch);
    patch.nature = 'a'.repeat(80);
    request.subscribe();
    answer('GET', teamFixture());
    const body = answer('PUT', teamFixture()) as {
      team_members: Array<{ nature: string }>;
    };
    expect(body.team_members[0].nature).toBe('jolly');
  });

  it('S13.8: a failed PUT is not retried', () => {
    const outcome = run();
    answer('GET', teamFixture());
    http
      .expectOne({ method: 'PUT', url: TEAM_URL })
      .flush({}, { status: 500, statusText: 'Error' });
    expect(outcome.error).toBeDefined();
    http.expectNone(TEAM_URL);
  });

  it('S13.8: a malformed or foreign response sends no PUT', () => {
    const foreign: TeamResponse = { ...teamFixture(), id: TEAM_ID + 1 };
    for (const body of [{}, foreign]) {
      const outcome = run();
      answer('GET', body);
      expect(outcome.error).toBeInstanceOf(Error);
      expect(outcome.error).not.toBeInstanceOf(TeamChangedError);
    }
  });

  it('S13.9: a changed team sends no PUT and refreshes the cache', () => {
    const outcome = run();
    const changed = recreatedTeam(teamFixture(), teamFixture().team_members);
    answer('GET', changed);
    expect(outcome.error).toBeInstanceOf(TeamChangedError);
    expect(service.currentTeams[0].team_members[0].id).toBe(200);
  });

  function failPut(status: number): void {
    answer('GET', teamFixture());
    http
      .expectOne({ method: 'PUT', url: TEAM_URL })
      .flush({}, { status, statusText: 'Error' });
  }

  function applied(): TeamResponse {
    const members = teamFixture([{ nature: null }]).team_members;
    return recreatedTeam(teamFixture(), members);
  }

  for (const status of [0, 502, 503, 504]) {
    it(`S13.8: status ${status} on PUT succeeds if the reread has the values`, () => {
      const outcome = run();
      failPut(status);
      answer('GET', applied());
      expect(outcome.result).toEqual(asTeam(applied()));
      expect(service.currentTeams[0]).toEqual(asTeam(applied()));
    });
  }

  it('S13.8: an unapplied uncertain PUT adopts the fresh team', () => {
    const outcome = run();
    failPut(503);
    const fresh = recreatedTeam(teamFixture(), teamFixture().team_members);
    answer('GET', fresh);
    expect((outcome.error as LoadoutUnconfirmedError).team).toEqual(
      asTeam(fresh),
    );
    expect(service.currentTeams[0]).toEqual(asTeam(fresh));
    expect(service.needsResync(TEAM_ID)).toBeFalse();
  });

  it('S13.8: a failed reread requires a resync', () => {
    const outcome = run();
    failPut(504);
    http
      .expectOne({ method: 'GET', url: TEAM_URL })
      .flush({}, { status: 500, statusText: 'Error' });
    expect((outcome.error as LoadoutUnconfirmedError).team).toBeNull();
    expect(service.needsResync(TEAM_ID)).toBeTrue();

    service.resyncTeam(TEAM_ID).subscribe();
    answer('GET', applied());
    expect(service.needsResync(TEAM_ID)).toBeFalse();
    expect(service.currentTeams[0]).toEqual(asTeam(applied()));
  });

  describe('timeouts', () => {
    beforeEach(() => {
      jasmine.clock().install();
      jasmine.clock().mockDate();
    });
    afterEach(() => jasmine.clock().uninstall());

    it('S13.8: a GET that times out sends no PUT and frees the queue', () => {
      const outcome = run();
      const req = http.expectOne(TEAM_URL);
      jasmine.clock().tick(TEAM_READ_TIMEOUT_MS + 1);
      expect(req.cancelled).toBeTrue();
      expect(outcome.error).toBeDefined();
      expect(service.isTeamWriting(TEAM_ID)).toBeFalse();
    });

    it('S13.8: a PUT that times out is confirmed with one reread', () => {
      const outcome = run();
      answer('GET', teamFixture());
      const put = http.expectOne({ method: 'PUT', url: TEAM_URL });
      jasmine.clock().tick(TEAM_WRITE_TIMEOUT_MS + 1);
      expect(put.cancelled).toBeTrue();
      answer('GET', applied());
      expect(outcome.result).toEqual(asTeam(applied()));
    });
  });

  it('S13.10: writes to the same team run one at a time', () => {
    run();
    service
      .updateTeamMemberLevel(TEAM_ID, 100, 60)
      .subscribe({ error: () => undefined });
    service.updateTeamEVs(TEAM_ID, []).subscribe();
    service.updateTeamMemberLevel(TEAM_ID + 1, 500, 60).subscribe();
    http.expectOne(`${TEAMS_URL}/${TEAM_ID + 1}/members/500/level`).flush({});

    answer('GET', teamFixture());
    http.expectNone(`${TEAM_URL}/members/100/level`);
    expect(service.isTeamWriting(TEAM_ID)).toBeTrue();
    answer('PUT', applied());

    http.expectNone(`${TEAM_URL}/update-evs`);
    http
      .expectOne(`${TEAM_URL}/members/100/level`)
      .flush({}, { status: 404, statusText: 'Not found' });
    http.expectOne(`${TEAM_URL}/update-evs`).flush({});
    expect(service.isTeamWriting(TEAM_ID)).toBeFalse();
  });

  it('S13.10: cancelling queued or active writes does not stall the queue', () => {
    const active = service.updateTeamEVs(TEAM_ID, []).subscribe();
    const dropped = service.updateTeamMemberLevel(TEAM_ID, 100, 60).subscribe();
    service.updateTeamMemberNickname(TEAM_ID, 100, 'x').subscribe();
    dropped.unsubscribe();
    active.unsubscribe();
    expect(http.expectOne(`${TEAM_URL}/update-evs`).cancelled).toBeTrue();
    http.expectOne(`${TEAM_URL}/members/100/nickname`).flush({});
    expect(service.isTeamWriting(TEAM_ID)).toBeFalse();
  });

  it('S13.7: toggling favorite keeps the cached members', () => {
    service.toggleTeamFavorite(TEAM_ID).subscribe();
    const late = recreatedTeam(teamFixture(), teamFixture().team_members);
    http
      .expectOne(`${TEAM_URL}/favorite`)
      .flush({ ...late, is_favorite: false, updated_at: '2026-12-30' });
    const [cached] = service.currentTeams;
    expect(cached.is_favorite).toBeFalse();
    expect(cached.updated_at).toBe('2026-12-30');
    expect(cached.team_members[0].id).toBe(100);
  });
});
