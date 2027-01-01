import {
  HttpTestingController,
  TestRequest,
} from '@angular/common/http/testing';
import { PokemonTeamCreate } from '../../shared/interfaces';
import {
  ActiveMember,
  CHARIZARD,
  FAVORITES_URL,
  LIGHTNING_ROD,
  MountedPage,
  PIKACHU,
  STATIC,
  TEAMS_URL,
  TEAM_URL,
  TRAINING_URL,
  VALIDATION_DETAIL,
  abilityUrl,
  activeMember,
  apiStats,
  cacheSessions,
  cachedSessionIds,
  currentModal,
  mountTeamPage,
  openRequests,
  reject,
  respond,
  sentBody,
  sessionResponse,
  setUpTestBed,
  takeRequest,
  tearDownTestBed,
} from '../../testing/active-team.fixtures';
import { all, find, query, setValue, text } from '../../testing/dom.fixtures';
import { pokemonFixture } from '../../testing/pokeapi.fixtures';
import { teamFixture } from '../../testing/team.fixtures';
import { Team } from './team';

const MEMBER_ID = 11;
const DELETE_URL = `${TEAM_URL}/${MEMBER_ID}`;
const ABILITY_ERROR = 'No se pudo guardar la habilidad. Inténtalo de nuevo.';
const ALERT = '.error-message[role="alert"]';
const SESSIONS = [sessionResponse(1, PIKACHU, apiStats(100))];

describe('Team B2 and B4', () => {
  let http: HttpTestingController;
  let view: MountedPage<Team>;

  beforeEach(() => {
    http = setUpTestBed();
  });

  afterEach(() => tearDownTestBed(http));

  for (const sessions of [[], SESSIONS]) {
    it(`B2.1: removing with ${sessions.length} cached sessions sends only the DELETE`, async () => {
      await mount();
      cacheSessions(http, sessions);
      await click('.cyber-button');
      respond(takeRequest(http, 'DELETE', DELETE_URL), {});
      await view.settle();

      expect(openRequests(http, TRAINING_URL)).toEqual([]);
      expect(all(view.root, '.team-pokemon-item').length).toBe(0);
      expect(cachedSessionIds()).toEqual([]);
    });
  }

  it('B2.4: a failed removal keeps everything and shows the error', async () => {
    await mount();
    cacheSessions(http, SESSIONS);
    await click('.cyber-button');
    reject(takeRequest(http, 'DELETE', DELETE_URL), 500, null);
    await view.settle();

    expect(text(query(view.root, ALERT))).toBe(
      'Error al eliminar el pokémon del equipo',
    );
    expect(all(view.root, '.team-pokemon-item').length).toBe(1);
    expect(cachedSessionIds()).toEqual([1]);
  });

  it('B2.5: adding from the page drops orphan sessions of that Pokémon', async () => {
    await mount([]);
    cacheSessions(http, [...SESSIONS, sessionResponse(2, CHARIZARD)]);
    view.page.searchedPokemon = pokemonFixture('pikachu/25', {
      abilities: 'static/9',
    });
    await view.settle();
    await click('.btn-add');
    respond(takeRequest(http, 'POST', TEAM_URL), activeMember(MEMBER_ID));
    await view.settle();

    expect(cachedSessionIds()).toEqual([2]);
  });

  it('B2.7: removing a member still reloads favorites', async () => {
    await mount();
    await click('.cyber-button');
    respond(takeRequest(http, 'DELETE', DELETE_URL), {});
    const reload = takeRequest(http, 'GET', FAVORITES_URL);
    respond(reload, []);
    expect(reload).toBeDefined();
  });

  it('B2.7: saving the team still clears the team and all sessions', async () => {
    await mount();
    respond(await saveTeam(), teamFixture());
    expect(openRequests(http)).toEqual(
      jasmine.arrayWithExactContents([
        `DELETE ${TEAM_URL}/clear-all`,
        `DELETE ${TRAINING_URL}/clear-all`,
      ]),
    );
  });

  it('B4.11: choosing another ability saves it', async () => {
    await mount();
    expect(select().value).toBe(STATIC);
    await choose(LIGHTNING_ROD);
    const req = takePatch();
    expect(sentBody(req)).toEqual({ selected_ability: LIGHTNING_ROD });

    await confirm(req, LIGHTNING_ROD);
    expect(select().value).toBe(LIGHTNING_ROD);
    expect(query(view.root, ALERT)).toBeNull();
  });

  const failures: Array<[number, unknown]> = [
    [404, 'Pokemon not found'],
    [422, VALIDATION_DETAIL],
  ];
  for (const [status, detail] of failures) {
    it(`B4.11: a ${status} restores the select and shows a friendly error`, async () => {
      await mount();
      await failChange(status, detail);
      expect(select().value).toBe(STATIC);
      expect(text(query(view.root, ALERT))).toBe(ABILITY_ERROR);
    });
  }

  it('B4.11: a later successful save clears the error', async () => {
    await mount();
    await failChange(500, 'Server error');
    expect(query(view.root, ALERT)).not.toBeNull();

    await choose(LIGHTNING_ROD);
    await confirm(takePatch(), LIGHTNING_ROD);
    expect(query(view.root, ALERT)).toBeNull();
    expect(select().value).toBe(LIGHTNING_ROD);
  });

  it('B4.11: retrying removes the alert so a second failure is announced', async () => {
    await mount();
    await failChange(500, 'Server error');
    const firstAlert = query(view.root, ALERT);

    await choose(LIGHTNING_ROD);
    expect(query(view.root, ALERT)).toBeNull();
    reject(takePatch());
    await view.settle();
    expect(query(view.root, ALERT)).not.toBe(firstAlert);
    expect(text(query(view.root, ALERT))).toBe(ABILITY_ERROR);
  });

  it('B4.9: leaving the page does not cancel the save', async () => {
    await mount();
    await choose(LIGHTNING_ROD);
    const req = takePatch();
    view.fixture.destroy();
    expect(req?.cancelled).toBeFalse();
  });

  it('B4.12: the saved team carries the new ability', async () => {
    await mount();
    await choose(LIGHTNING_ROD);
    await confirm(takePatch(), LIGHTNING_ROD);
    const body = sentBody(await saveTeam()) as PokemonTeamCreate | undefined;
    expect(body?.team_members[0].selected_ability).toBe(LIGHTNING_ROD);
  });

  async function mount(
    members: ActiveMember[] = [activeMember(MEMBER_ID)],
  ): Promise<void> {
    view = await mountTeamPage(http, members);
  }

  async function click(selector: string): Promise<void> {
    find(view.root, selector).click();
    await view.settle();
  }

  function select(): HTMLSelectElement {
    return find<HTMLSelectElement>(view.root, `select#ability-${PIKACHU}`);
  }

  async function choose(ability: string): Promise<void> {
    setValue(select(), ability);
    await view.settle();
  }

  function takePatch(): TestRequest | undefined {
    return takeRequest(http, 'PATCH', abilityUrl(MEMBER_ID));
  }

  async function confirm(
    req: TestRequest | undefined,
    ability: string,
  ): Promise<void> {
    respond(req, activeMember(MEMBER_ID, { selected_ability: ability }));
    await view.settle();
  }

  async function failChange(status: number, detail: unknown): Promise<void> {
    await choose(LIGHTNING_ROD);
    reject(takePatch(), status, detail);
    await view.settle();
  }

  async function saveTeam(): Promise<TestRequest | undefined> {
    await click('.btn-save-team');
    currentModal().onConfirm?.();
    respond(takeRequest(http, 'GET', TRAINING_URL), SESSIONS);
    await view.settle();
    return takeRequest(http, 'POST', TEAMS_URL);
  }
});
