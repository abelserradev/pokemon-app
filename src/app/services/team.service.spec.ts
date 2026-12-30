import {
  HttpTestingController,
  TestRequest,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TeamPokemonItem } from '../shared/team-pokemon.types';
import {
  ActiveMember,
  CHARIZARD,
  LIGHTNING_ROD,
  Outcome,
  PIKACHU,
  STATIC,
  TEAM_URL,
  VALIDATION_DETAIL,
  abilitiesOf,
  abilityUrl,
  activeMember,
  cacheSessions,
  cachedSessionIds,
  observe,
  openRequests,
  pendingRequests,
  reject,
  respond,
  sentBody,
  sessionResponse,
  setUpTestBed,
  takeRequest,
  tearDownTestBed,
} from '../testing/active-team.fixtures';
import { pokemonFixture } from '../testing/pokeapi.fixtures';
import { TeamService } from './team.service';
import { TrainingService } from './training.service';

const FIRST = 11;
const SECOND = 12;
const THIRD_ABILITY = 'overgrow';
const CONFIRMED = 'confirmed-by-api';
const pikachu = pokemonFixture('pikachu/25');

interface Reply {
  label: string;
  send(req: TestRequest | undefined, ability: string): void;
}

const ACCEPTED: Reply = {
  label: 'success',
  send: (req, ability) =>
    respond(req, activeMember(FIRST, { selected_ability: ability })),
};
const REFUSED: Reply = { label: 'failure', send: (req) => reject(req) };

describe('TeamService B2 and B4', () => {
  let http: HttpTestingController;
  let service: TeamService;

  beforeEach(() => {
    http = setUpTestBed();
    service = TestBed.inject(TeamService);
    load([
      activeMember(FIRST),
      activeMember(SECOND, { pokemon_id: CHARIZARD }),
    ]);
    cacheSessions(http, [
      sessionResponse(1, PIKACHU),
      sessionResponse(2, CHARIZARD),
      sessionResponse(3, PIKACHU),
    ]);
  });

  afterEach(() => tearDownTestBed(http));

  describe('training cache', () => {
    it('B2.2: removing a member drops all its sessions without HTTP', () => {
      remove(FIRST);
      expect(cachedSessionIds()).toEqual([2]);
      expect(openRequests(http)).toEqual([]);
    });

    it('B2.3: sessions shared by another member stay until the last one goes', () => {
      load([activeMember(FIRST), activeMember(SECOND)]);
      remove(FIRST);
      expect(cachedSessionIds()).toEqual([1, 2, 3]);
      remove(SECOND);
      expect(cachedSessionIds()).toEqual([2]);
    });

    it('B2.4: a failed removal keeps the team and the sessions', () => {
      const outcome = observe(service.removeFromTeam(FIRST));
      reject(takeRequest(http, 'DELETE', `${TEAM_URL}/${FIRST}`));
      expect(outcome.error).toBeDefined();
      expect(ids()).toEqual([FIRST, SECOND]);
      expect(cachedSessionIds()).toEqual([1, 2, 3]);
    });

    it('B2.5: adding a member drops earlier sessions of that Pokémon', () => {
      load([]);
      observe(service.addToTeam(pikachu, STATIC));
      expect(cachedSessionIds()).toEqual([1, 2, 3]);
      respond(takeRequest(http, 'POST', TEAM_URL), activeMember(FIRST));
      expect(cachedSessionIds()).toEqual([2]);
    });

    it('B2.5: a rejected addition keeps the sessions', () => {
      const outcome = observe(service.addToTeam(pikachu, STATIC));
      reject(takeRequest(http, 'POST', TEAM_URL), 400);
      expect(outcome.error).toBeDefined();
      expect(cachedSessionIds()).toEqual([1, 2, 3]);
    });

    it('B2.2: removing an id missing from the cache keeps every session', () => {
      remove(999);
      expect(cachedSessionIds()).toEqual([1, 2, 3]);
    });

    it('B2.2: discarding sessions emits only when the cache changes', () => {
      const training = TestBed.inject(TrainingService);
      const emissions = observe(training.trainingSessions$);
      training.discardSessionsFor(PIKACHU);
      training.discardSessionsFor(PIKACHU);
      expect(emissions.values.map((list) => list.length)).toEqual([3, 1]);
    });

    it('B2.6: the manual reset by Pokémon no longer exists', () => {
      expect(
        'resetTrainingForPokemon' in TestBed.inject(TrainingService),
      ).toBeFalse();
    });
  });

  describe('updateAbility', () => {
    it('B4.1: does nothing until subscribed, then sends the PATCH', () => {
      const request = service.updateAbility(FIRST, LIGHTNING_ROD);
      expect(openRequests(http)).toEqual([]);
      expect(member().selected_ability).toBe(STATIC);

      observe(request);
      expect(sentBody(takePatch())).toEqual({
        selected_ability: LIGHTNING_ROD,
      });
    });

    it('B4.2: shows the new ability as soon as it is subscribed', () => {
      const emissions = observe(service.team$);
      change(LIGHTNING_ROD);
      expect(abilitiesOf(emissions.values.at(-1)?.[0])).toEqual([
        LIGHTNING_ROD,
        LIGHTNING_ROD,
      ]);
    });

    it('B4.3: adopts the confirmed ability, emits the member and completes', () => {
      const outcome = change(LIGHTNING_ROD);
      expect(outcome.values).toEqual([]);

      confirm(CONFIRMED);
      expect(shown()).toEqual([CONFIRMED, CONFIRMED]);
      expect(outcome.values.length).toBe(1);
      expect(abilitiesOf(outcome.values[0])).toEqual([CONFIRMED, CONFIRMED]);
      expect(outcome.completed).toBeTrue();
    });

    const replies: Array<[string, (req: TestRequest | undefined) => void]> = [
      [
        'success',
        (req) =>
          respond(
            req,
            activeMember(FIRST, {
              selected_ability: LIGHTNING_ROD,
              level: 1,
              nickname: 'Otro',
              pokemon_artwork: 'remote.png',
            }),
          ),
      ],
      ['failure', (req) => reject(req)],
    ];
    for (const [label, reply] of replies) {
      it(`B4.4: keeps local fields while waiting and after ${label}`, () => {
        Object.assign(member(), {
          pokemon: pikachu,
          evs: { hp: 4 },
          card_presentation: { artwork_url: 'local.png' },
          nickname: 'Chispa',
        });
        const local = withoutAbility(member());
        const other = structuredClone(member(SECOND));

        change(LIGHTNING_ROD);
        expect(withoutAbility(member())).toEqual(local);
        reply(takePatch());
        expect(withoutAbility(member())).toEqual(local);
        expect(member(SECOND)).toEqual(other);
      });
    }

    const failures: Array<[string, (req: TestRequest | undefined) => void]> = [
      ['404', (req) => reject(req, 404, 'Not found')],
      ['422', (req) => reject(req, 422, VALIDATION_DETAIL)],
      ['500', (req) => reject(req)],
      ['a network error', (req) => req?.error(new ProgressEvent('error'))],
    ];
    for (const [name, failRequest] of failures) {
      it(`B4.5: ${name} restores the confirmed ability and propagates`, () => {
        const outcome = change(LIGHTNING_ROD);
        failRequest(takePatch());
        expect(shown()).toEqual(both(STATIC));
        expect(outcome.error).toBeDefined();
      });
    }

    for (const legacy of [null, '']) {
      it(`B4.5: restores the legacy value ${JSON.stringify(legacy)}`, () => {
        load([activeMember(FIRST, { selected_ability: legacy })]);
        change(LIGHTNING_ROD);
        reject(takePatch());
        expect(shown()).toEqual(both(legacy));
      });
    }

    it('B4.6: an unknown id fails without HTTP', () => {
      const outcome = observe(service.updateAbility(999, LIGHTNING_ROD));
      expect(outcome.error).toBeDefined();
      expect(openRequests(http)).toEqual([]);
    });

    it('B4.7: queues the changes of one member in order', () => {
      change(LIGHTNING_ROD);
      change(THIRD_ABILITY);
      change(STATIC);
      for (const ability of [LIGHTNING_ROD, THIRD_ABILITY, STATIC]) {
        const req = takePatch();
        expect(sentBody(req)).toEqual({ selected_ability: ability });
        respond(req, activeMember(FIRST, { selected_ability: ability }));
      }
      expect(openRequests(http)).toEqual([]);
    });

    it('B4.7: saves different members in parallel', () => {
      change(LIGHTNING_ROD);
      change(THIRD_ABILITY, SECOND);
      expect(pendingRequests(http, 'PATCH', abilityUrl(FIRST)).length).toBe(1);
      expect(pendingRequests(http, 'PATCH', abilityUrl(SECOND)).length).toBe(1);
    });

    const sequences: Array<[Reply, Reply, string]> = [
      [ACCEPTED, REFUSED, LIGHTNING_ROD],
      [REFUSED, ACCEPTED, THIRD_ABILITY],
      [REFUSED, REFUSED, STATIC],
    ];
    for (const [first, second, expected] of sequences) {
      it(`B4.8: queued changes (${first.label}, ${second.label}) end in ${expected}`, () => {
        change(LIGHTNING_ROD);
        change(THIRD_ABILITY);
        first.send(takePatch(), LIGHTNING_ROD);
        expect(shown()).toEqual(both(THIRD_ABILITY));
        second.send(takePatch(), THIRD_ABILITY);
        expect(shown()).toEqual(both(expected));
      });
    }

    it('B4.8: a change after the queue drained starts from the confirmed value', () => {
      change(LIGHTNING_ROD);
      confirm(LIGHTNING_ROD);
      change(THIRD_ABILITY);
      reject(takePatch());
      expect(shown()).toEqual(both(LIGHTNING_ROD));
    });

    it('B4.9: unsubscribing keeps the request and the queue', () => {
      change(LIGHTNING_ROD).subscription.unsubscribe();
      change(THIRD_ABILITY).subscription.unsubscribe();
      confirm(LIGHTNING_ROD);
      reject(takePatch());
      expect(shown()).toEqual(both(LIGHTNING_ROD));
    });

    const removals: Array<[string, () => void, number[]]> = [
      ['removeFromTeam', () => remove(FIRST), [SECOND]],
      [
        'clearTeam',
        () => {
          observe(service.clearTeam());
          respond(takeRequest(http, 'DELETE', `${TEAM_URL}/clear-all`), {});
        },
        [],
      ],
      ['clearCache', () => service.clearCache(), []],
    ];
    for (const [name, drop, remaining] of removals) {
      it(`B4.10: a late outcome after ${name} does not restore the member`, () => {
        for (const reply of [ACCEPTED, REFUSED]) {
          load([
            activeMember(FIRST),
            activeMember(SECOND, { pokemon_id: CHARIZARD }),
          ]);
          change(LIGHTNING_ROD);
          const req = takePatch();
          drop();
          // Cancelling the orphaned request is an acceptable implementation.
          if (req && !req.cancelled) {
            reply.send(req, LIGHTNING_ROD);
          }
          expect(ids()).toEqual(remaining);
        }
      });
    }

    it('B4.3: a matching confirmation does not emit team$ again', () => {
      change(LIGHTNING_ROD);
      const emissions = observe(service.team$);
      confirm(LIGHTNING_ROD);
      expect(emissions.values.length).toBe(1);
    });

    it('B4.2: resyncs selectedAbility when only that field differs', () => {
      member().selectedAbility = LIGHTNING_ROD;
      observe(service.updateAbility(FIRST, STATIC));
      expect(shown()).toEqual(both(STATIC));
    });

    it('B4.10: a late success still completes for its subscriber', () => {
      const outcome = change(LIGHTNING_ROD);
      service.clearCache();
      confirm(CONFIRMED);
      expect(abilitiesOf(outcome.values[0])).toEqual([CONFIRMED, CONFIRMED]);
      expect(outcome.completed).toBeTrue();
    });

    it('B4.10: applies the result to the member reloaded meanwhile', () => {
      change(LIGHTNING_ROD);
      load([activeMember(FIRST, { level: 60 })]);
      confirm(CONFIRMED);
      expect(shown()).toEqual([CONFIRMED, CONFIRMED]);
      expect(member().level).toBe(60);
    });
  });

  describe('loadTeam overlapping updateAbility', () => {
    const STALE = [
      activeMember(FIRST, { level: 60 }),
      activeMember(SECOND, { pokemon_id: CHARIZARD }),
    ];

    it('B4.10: a stale GET keeps the ability confirmed while it was in flight', () => {
      change(LIGHTNING_ROD);
      const reload = startLoad();
      confirm(CONFIRMED);
      reload.answer();

      expect(shown()).toEqual(both(CONFIRMED));
      expect(member().level).toBe(60);
      expect(abilitiesOf(reload.outcome.values[0][0])).toEqual([
        CONFIRMED,
        CONFIRMED,
      ]);
      expect(member(SECOND).selected_ability).toBe(STATIC);
    });

    it('B4.10: overlapping GETs each keep that ability', () => {
      change(LIGHTNING_ROD);
      const earlier = startLoad();
      const later = startLoad();
      confirm(CONFIRMED);

      earlier.answer();
      expect(shown()).toEqual(both(CONFIRMED));
      later.answer();
      expect(shown()).toEqual(both(CONFIRMED));
    });

    it('B4.8: a stale GET keeps the queued choice until the queue drains', () => {
      change(LIGHTNING_ROD);
      change(THIRD_ABILITY);
      const reload = startLoad();
      confirm(LIGHTNING_ROD);
      reload.answer();
      expect(shown()).toEqual(both(THIRD_ABILITY));

      reject(takePatch());
      expect(shown()).toEqual(both(LIGHTNING_ROD));
    });

    it('B4.10: a GET started after the confirmation trusts the API', () => {
      change(LIGHTNING_ROD);
      reject(startLoad().req);
      confirm(CONFIRMED);
      load(STALE);
      expect(member().selected_ability).toBe(STATIC);
    });

    function startLoad() {
      const outcome = observe(service.loadTeam());
      const req = takeRequest(http, 'GET', TEAM_URL);
      return { outcome, req, answer: () => respond(req, STALE) };
    }
  });

  function load(members: ActiveMember[]): void {
    service.loadTeam().subscribe();
    respond(takeRequest(http, 'GET', TEAM_URL), members);
  }

  function remove(id: number): void {
    observe(service.removeFromTeam(id));
    respond(takeRequest(http, 'DELETE', `${TEAM_URL}/${id}`), {});
  }

  function ids(): Array<number | undefined> {
    return service.getCurrentTeam().map((m) => m.id);
  }

  function member(id = FIRST): TeamPokemonItem {
    const found = service.getCurrentTeam().find((m) => m.id === id);
    if (!found) {
      fail(`Member ${id} is missing`);
    }
    return found ?? { pokemon_id: 0, pokemon_name: '', selected_ability: '' };
  }

  function change(ability: string, id = FIRST): Outcome<TeamPokemonItem> {
    // ngModel has already written this field when (change) fires.
    member(id).selectedAbility = ability;
    return observe(service.updateAbility(id, ability));
  }

  function takePatch(): TestRequest | undefined {
    return takeRequest(http, 'PATCH', abilityUrl(FIRST));
  }

  function confirm(ability: string): void {
    ACCEPTED.send(takePatch(), ability);
  }

  function shown(): unknown {
    return abilitiesOf(member());
  }

  function both(ability: string | null): unknown[] {
    return [ability, ability];
  }

  function withoutAbility(item: TeamPokemonItem): Partial<TeamPokemonItem> {
    const copy = { ...item };
    delete copy.selectedAbility;
    return { ...copy, selected_ability: '' };
  }
});
