import {
  HttpTestingController,
  TestRequest,
} from '@angular/common/http/testing';
import { EnvironmentProviders, Provider, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, Subscription } from 'rxjs';
import { environment } from '../../environments/environment';
import { HoloCardScene } from '../components/holo-pokemon-card/holo-card-scene';
import { Team } from '../pages/team/team';
import { ModalConfig, ModalService } from '../services/modal.service';
import { TrainingService } from '../services/training.service';
import { TeamPokemonItem } from '../shared/team-pokemon.types';
import {
  reportFailure,
  resetBrowserState,
  testProviders,
} from './dom.fixtures';
import { FakePokeApi } from './pokeapi-server.fixtures';
import { SPRITES, artwork } from './pokeapi.fixtures';
import { MemberPayload, MemberResponse } from './team.fixtures';

export const API = `${environment.apiUrl}/pokemon`;
export const TEAM_URL = `${API}/team`;
export const TEAMS_URL = `${API}/teams`;
export const TRAINING_URL = `${API}/training`;
export const FAVORITES_URL = `${API}/favorites/smart?limit=5`;

export const PIKACHU = 25;
export const CHARIZARD = 6;
export const STATIC = 'static';
export const LIGHTNING_ROD = 'lightning-rod';

export const VALIDATION_DETAIL = [
  { type: 'string_type', loc: ['body', 'field'], msg: 'Invalid input' },
];

export function abilityUrl(id: number): string {
  return `${TEAM_URL}/${id}/ability`;
}

// --- HTTP -------------------------------------------------------------------

export function pendingRequests(
  http: HttpTestingController,
  method: string,
  url: string,
): TestRequest[] {
  return http.match((r) => r.method === method && r.urlWithParams === url);
}

/** Unlike expectOne, a missing request is an assertion failure. */
export function takeRequest(
  http: HttpTestingController,
  method: string,
  url: string,
): TestRequest | undefined {
  const found = pendingRequests(http, method, url);
  if (found.length !== 1) {
    reportFailure(`${method} ${url}: expected 1 request, got ${found.length}`);
  }
  return found[0];
}

/** Requests still open, as "METHOD url" for readable diffs. */
export function openRequests(
  http: HttpTestingController,
  prefix = environment.apiUrl,
): string[] {
  return http
    .match((r) => r.url.startsWith(prefix))
    .map((r) => `${r.request.method} ${r.request.urlWithParams}`);
}

// The serialized form drops undefined keys, as the wire does.
export function sentBody(req: TestRequest | undefined): unknown {
  const body = req?.request.serializeBody();
  return typeof body === 'string' ? JSON.parse(body) : undefined;
}

export function respond(req: TestRequest | undefined, body: object): void {
  req?.flush(structuredClone(body));
}

export function reject(
  req: TestRequest | undefined,
  status = 500,
  detail: unknown = 'Server error',
): void {
  req?.flush({ detail }, { status, statusText: 'Error' });
}

export interface Outcome<T> {
  values: T[];
  error?: unknown;
  completed: boolean;
  subscription: Subscription;
}

export function observe<T>(source: Observable<T>): Outcome<T> {
  const outcome: Outcome<T> = {
    values: [],
    completed: false,
    subscription: Subscription.EMPTY,
  };
  outcome.subscription = source.subscribe({
    next: (value) => outcome.values.push(value),
    error: (err: unknown) => (outcome.error = err),
    complete: () => (outcome.completed = true),
  });
  return outcome;
}

// --- TestBed ----------------------------------------------------------------

export function setUpTestBed(
  extra: Array<Provider | EnvironmentProviders> = [],
): HttpTestingController {
  resetBrowserState();
  TestBed.configureTestingModule({ providers: [...testProviders(), ...extra] });
  return TestBed.inject(HttpTestingController);
}

export function tearDownTestBed(http: HttpTestingController): void {
  // Team reloads favorites without an error handler.
  pendingRequests(http, 'GET', FAVORITES_URL).forEach((req) => req.flush([]));
  new FakePokeApi(http).drain();
  http.verify();
  localStorage.clear();
  TestBed.resetTestingModule();
}

export function currentModal(): ModalConfig {
  const { values, subscription } = observe(
    TestBed.inject(ModalService).modalConfig$,
  );
  subscription.unsubscribe();
  return values[0];
}

export interface MountedPage<T> {
  fixture: ComponentFixture<T>;
  page: T;
  root: HTMLElement;
  pokeApi: FakePokeApi;
  settle(): Promise<void>;
}

export function createPage<T>(
  http: HttpTestingController,
  component: Type<T>,
): MountedPage<T> {
  const fixture = TestBed.createComponent(component);
  const pokeApi = new FakePokeApi(http);
  fixture.detectChanges();
  return {
    fixture,
    page: fixture.componentInstance,
    root: fixture.nativeElement as HTMLElement,
    pokeApi,
    settle: () => pokeApi.settle(fixture),
  };
}

// tsconfig.app.json type-checks this folder without Jasmine typings.
const runner = globalThis as unknown as {
  spyOn(target: HoloCardScene, method: 'mount'): { and: { resolveTo(): void } };
};

export async function mountTeamPage(
  http: HttpTestingController,
  members: ActiveMember[],
): Promise<MountedPage<Team>> {
  // Headless Karma has no WebGL; the card layout does not depend on the scene.
  runner.spyOn(HoloCardScene.prototype, 'mount').and.resolveTo();
  const mounted = createPage(http, Team);
  respond(takeRequest(http, 'GET', TEAM_URL), members);
  await mounted.settle();
  return mounted;
}

// --- Active team and training -----------------------------------------------

/** UserPokemonResponse; legacy rows may carry a null ability. */
export interface ActiveMember {
  id: number;
  user_id: number;
  pokemon_id: number;
  pokemon_name: string;
  pokemon_sprite: string;
  pokemon_artwork: string;
  pokemon_types: string[];
  selected_ability: string | null;
  nickname: string | null;
  level: number;
  added_at: string;
}

export function activeMember(
  id: number,
  overrides: Partial<ActiveMember> = {},
): ActiveMember {
  const pokemonId = overrides.pokemon_id ?? PIKACHU;
  return {
    id,
    user_id: 3,
    pokemon_id: pokemonId,
    pokemon_name: pokemonId === CHARIZARD ? 'charizard' : 'pikachu',
    pokemon_sprite: `${SPRITES}/${pokemonId}.png`,
    pokemon_artwork: artwork(pokemonId),
    pokemon_types: ['electric'],
    selected_ability: STATIC,
    nickname: null,
    level: 50,
    added_at: '2026-12-01T10:00:00',
    ...overrides,
  };
}

export function abilitiesOf(
  member: TeamPokemonItem | undefined,
): Array<string | undefined> {
  return [member?.selected_ability, member?.selectedAbility];
}

export type ApiStats = Record<string, number>;

const API_STAT_KEYS = [
  'hp',
  'attack',
  'defense',
  'special-attack',
  'special-defense',
  'speed',
];

/** Six values in PokeAPI order, keyed as the backend expects. */
export function apiStats(...values: number[]): ApiStats {
  return Object.fromEntries(
    API_STAT_KEYS.map((key, i) => [key, values[i] ?? 0]),
  );
}

interface SessionResponse {
  id: number;
  user_id: number;
  pokemon_id: number;
  pokemon_name: string;
  pokemon_sprite: string;
  pokemon_types: string[];
  base_stats: ApiStats;
  current_evs: ApiStats;
  max_evs: ApiStats;
  remaining_points: number;
  is_completed: boolean;
}

export function sessionResponse(
  id: number,
  pokemonId = PIKACHU,
  evs: ApiStats = apiStats(),
): SessionResponse {
  const spent = Object.values(evs).reduce((sum, ev) => sum + ev, 0);
  return {
    id,
    user_id: 3,
    pokemon_id: pokemonId,
    pokemon_name: `pokemon-${pokemonId}`,
    pokemon_sprite: `${SPRITES}/${pokemonId}.png`,
    pokemon_types: ['electric'],
    base_stats: apiStats(50, 60, 70, 80, 90, 100),
    current_evs: evs,
    max_evs: apiStats(252, 252, 252, 252, 252, 252),
    remaining_points: 510 - spent,
    is_completed: spent > 0,
  };
}

export function cacheSessions(
  http: HttpTestingController,
  sessions: SessionResponse[],
): void {
  TestBed.inject(TrainingService).loadTrainingSessions().subscribe();
  respond(takeRequest(http, 'GET', TRAINING_URL), sessions);
}

export function cachedSessionIds(): Array<number | undefined> {
  return TestBed.inject(TrainingService).currentSessions.map((s) => s.id);
}

// --- Saved team moves -------------------------------------------------------

const MOVE_KEYS = ['move_1', 'move_2', 'move_3', 'move_4'] as const;

export type Moves = Pick<MemberPayload, (typeof MOVE_KEYS)[number]>;

export function moves(...values: Array<string | null>): Moves {
  return Object.fromEntries(
    MOVE_KEYS.map((key, i) => [key, values[i] ?? null]),
  ) as Moves;
}

/** Keeps undefined slots visible, so a missing null fails the comparison. */
export function movesOf(member: Partial<Moves> | null | undefined): unknown {
  return Object.fromEntries(MOVE_KEYS.map((key) => [key, member?.[key]]));
}

export function withoutMoves(member: object): object {
  return Object.fromEntries(
    Object.entries(member).filter(
      ([key]) => !(MOVE_KEYS as readonly string[]).includes(key),
    ),
  );
}
/** Differs from the local member in every editable field. */
export function divergentResponse(
  member: MemberResponse,
  saved: Moves,
): MemberResponse {
  return {
    ...member,
    ...saved,
    id: member.id + 1000,
    nickname: 'Otro',
    level: 1,
    nature: 'bold',
    held_item: 'leftovers',
    selected_ability: 'other',
    evs: apiStats(4),
    ivs: apiStats(31),
  };
}
