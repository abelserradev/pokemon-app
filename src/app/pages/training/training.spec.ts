import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TrainingService } from '../../services/training.service';
import { PokemonStats } from '../../shared/interfaces';
import {
  ApiStats,
  CHARIZARD,
  MountedPage,
  PIKACHU,
  TEAMS_URL,
  TEAM_URL,
  TRAINING_URL,
  activeMember,
  apiStats,
  cacheSessions,
  createPage,
  openRequests,
  pendingRequests,
  respond,
  sentBody,
  sessionResponse,
  setUpTestBed,
  takeRequest,
  tearDownTestBed,
} from '../../testing/active-team.fixtures';
import { all, find, isDisabled, setValue } from '../../testing/dom.fixtures';
import { TEAM_ID, teamFixture } from '../../testing/team.fixtures';
import { Training } from './training';

const STATS: Array<keyof PokemonStats> = [
  'hp',
  'attack',
  'defense',
  'specialAttack',
  'specialDefense',
  'speed',
];
const EMPTY_FORM = formOf(() => null);
const DRAFT_VALUES = [1, 2, 3, 4, 5, 6];
const DRAFT = formOf((i) => DRAFT_VALUES[i]);
const FIRST_EVS = apiStats(4, 8, 12, 16, 20, 24);
const SECOND_EVS = apiStats(200);
const ADDED = [10, 20, 30, 40, 50, 60];
const TRAINED_EVS = apiStats(14, 28, 42, 56, 70, 84);
const SESSIONS = [
  sessionResponse(1, PIKACHU, FIRST_EVS),
  sessionResponse(2, CHARIZARD, SECOND_EVS),
];

function formOf<T>(read: (index: number) => T): Record<keyof PokemonStats, T> {
  return Object.fromEntries(STATS.map((key, i) => [key, read(i)])) as Record<
    keyof PokemonStats,
    T
  >;
}

function expectedBody(evs: ApiStats, max: ApiStats, left: number): object {
  return {
    current_evs: evs,
    max_evs: max,
    training_points: left,
    is_completed: true,
  };
}

// Max stats = base + floor((2 * base + EV / 4) / 100) + 10 (HP) or 5 (rest),
// from the fixture bases 50..100. E.g. HP: 50 + 1 + 10; speed: 100 + 2 + 5.
// Points left: 510 - 294 EVs spent.
const TRAINED_BODY = expectedBody(
  TRAINED_EVS,
  apiStats(61, 66, 76, 86, 96, 107),
  216,
);

describe('Training B3', () => {
  let http: HttpTestingController;
  let view: MountedPage<Training>;
  let page: Training;

  beforeEach(() => {
    http = setUpTestBed();
  });

  afterEach(() => tearDownTestBed(http));

  const moves: Array<[string, number, (t: Training) => void]> = [
    ['goToPokemon', 0, (t) => t.goToPokemon(1)],
    ['nextPokemon', 0, (t) => t.nextPokemon()],
    ['previousPokemon', 1, (t) => t.previousPokemon()],
  ];
  for (const [name, start, move] of moves) {
    it(`B3.1: ${name} clears the six unapplied stats`, () => {
      mount();
      page.goToPokemon(start);
      fill(DRAFT_VALUES);
      expect(page.trainingForm.value).toEqual(DRAFT);

      move(page);
      view.fixture.detectChanges();
      expect(page.trainingForm.value).toEqual(EMPTY_FORM);
      expect(inputs().map((input) => input.value)).toEqual(STATS.map(() => ''));
    });
  }

  it('B3.2: validation reflects the new session immediately', () => {
    mount();
    // HP only, so a delayed revalidation fails even once attack is cleared.
    setValue(inputs()[0], '50');
    view.fixture.detectChanges();
    expect(isDisabled(applyButton())).toBeFalse();

    page.nextPokemon();
    view.fixture.detectChanges();
    expect(page.validation).toEqual(
      jasmine.objectContaining({
        totalPoints: 0,
        isValid: false,
        remainingPoints: 310,
      }),
    );
    expect(isDisabled(applyButton())).toBeTrue();
  });

  it('B3.3: applying right after switching sends nothing', () => {
    mount();
    setValue(inputs()[0], '50');
    page.nextPokemon();
    expect(() => page.applyTraining()).not.toThrow();
    expect(openRequests(http)).toEqual([]);
  });

  it('B3.4: impossible moves keep the draft', () => {
    mount();
    fill(DRAFT_VALUES);
    page.goToPokemon(-1);
    page.goToPokemon(SESSIONS.length);
    page.previousPokemon();
    expect(page.trainingForm.value).toEqual(DRAFT);

    page.goToPokemon(1);
    fill(DRAFT_VALUES);
    page.nextPokemon();
    expect(page.trainingForm.value).toEqual(DRAFT);
  });

  it('B3.5: the form has six empty controls limited to 0-252', () => {
    mount();
    expect(Object.keys(page.trainingForm.controls)).toEqual(
      jasmine.arrayWithExactContents(STATS),
    );
    expect(page.trainingForm.value).toEqual(EMPTY_FORM);
    for (const key of STATS) {
      const control = page.trainingForm.controls[key];
      const validity = [-1, 0, 252, 253].map((value) => {
        control.setValue(value);
        return control.valid;
      });
      expect(validity).withContext(key).toEqual([false, true, true, false]);
    }
  });

  it('B3.6: applying sends the summed EVs and clears the form', () => {
    mount();
    expect(apply()).toEqual(TRAINED_BODY);
    expect(page.trainingForm.value).toEqual(EMPTY_FORM);
    expect(openRequests(http)).toEqual([]);
  });

  it('B3.6: blank controls count as zero in the body', () => {
    mount();
    setValue(inputs()[0], '100');
    page.applyTraining();
    // Same max stats as TRAINED_BODY: no stat crosses another multiple of 100.
    expect(sentBody(takeRequest(http, 'PUT', `${TRAINING_URL}/1`))).toEqual(
      expectedBody(
        apiStats(104, 8, 12, 16, 20, 24),
        apiStats(61, 66, 76, 86, 96, 107),
        326,
      ),
    );
  });

  it('B3.6: TrainingService.applyTraining keeps its request body', () => {
    cacheSessions(http, SESSIONS);
    const service = TestBed.inject(TrainingService);
    service
      .applyTraining(
        1,
        formOf((i) => ADDED[i]),
        service.currentSessions[0].currentEVs,
      )
      .subscribe();
    expect(sentBody(takeRequest(http, 'PUT', `${TRAINING_URL}/1`))).toEqual(
      TRAINED_BODY,
    );
  });

  it('B3.7: training a saved team updates its EVs with the same keys', () => {
    localStorage.setItem('currentTrainingTeamId', String(TEAM_ID));
    mount(() => respond(takeRequest(http, 'GET', TEAMS_URL), [teamFixture()]));
    apply();
    expect(
      sentBody(
        takeRequest(http, 'PATCH', `${TEAMS_URL}/${TEAM_ID}/update-evs`),
      ),
    ).toEqual({
      updated_members: [
        { pokemon_id: PIKACHU, evs: TRAINED_EVS },
        { pokemon_id: CHARIZARD, evs: SECOND_EVS },
      ],
    });
  });

  it('B2.7: resetting deletes the session and reloads the list', () => {
    mount();
    find(view.root, '.btn-reset').click();
    respond(takeRequest(http, 'DELETE', `${TRAINING_URL}/1`), {});
    respond(takeRequest(http, 'GET', TRAINING_URL), [SESSIONS[1]]);
    expect(page.currentSession?.id).toBe(2);
  });

  function mount(beforeTeam?: () => void): void {
    view = createPage(http, Training);
    page = view.page;
    beforeTeam?.();
    respond(takeRequest(http, 'GET', TEAM_URL), [
      activeMember(11),
      activeMember(12, { pokemon_id: CHARIZARD }),
    ]);
    // The page asks for sessions both from team$ and from loadTeam.
    const loads = pendingRequests(http, 'GET', TRAINING_URL);
    expect(loads.length).toBeGreaterThan(0);
    loads.forEach((req) => respond(req, SESSIONS));
    view.fixture.detectChanges();
  }

  function inputs(): HTMLInputElement[] {
    return all<HTMLInputElement>(view.root, 'input.stat-input');
  }

  function fill(values: number[]): void {
    inputs().forEach((input, i) => setValue(input, String(values[i])));
  }

  function applyButton(): HTMLElement {
    return find(view.root, '.btn-apply');
  }

  function apply(): unknown {
    fill(ADDED);
    view.fixture.detectChanges();
    applyButton().click();
    const req = takeRequest(http, 'PUT', `${TRAINING_URL}/1`);
    respond(req, sessionResponse(1, PIKACHU, TRAINED_EVS));
    return sentBody(req);
  }
});
