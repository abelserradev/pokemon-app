import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';

import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { authInterceptor } from '../interceptors/auth.interceptor';
import { PokemonComponent } from '../pages/pokemon/pokemon.component';
import {
  API,
  FAVORITES_URL,
  PIKACHU,
  createPage,
  observe,
  openRequests,
  reject,
  respond,
  sentBody,
  setUpTestBed,
  takeRequest,
  tearDownTestBed,
} from '../testing/active-team.fixtures';
import { all } from '../testing/dom.fixtures';
import { Auth, User } from './auth';
import { FavoritesService, SmartFavorite } from './favorites.service';

const TOKEN = 'session-token';
const TRACK_URL = `${API}/search/track`;
const HISTORY_URL = `${API}/search/history?limit=10`;
const USER: User = {
  id: 3,
  email: 'trainer@example.com',
  created_at: '2026-12-01T10:00:00',
  is_active: true,
};
const SEARCH = {
  pokemon_id: PIKACHU,
  pokemon_name: 'pikachu',
  pokemon_sprite: 'pikachu.png',
  pokemon_types: ['electric'],
};
const FAVORITE: SmartFavorite = {
  ...SEARCH,
  relevance_score: 1,
  source: 'search_history',
};

const SKIPPED = {
  requests: [],
  values: [],
  error: undefined,
  completed: true,
};

describe('FavoritesService B6', () => {
  const originalBypass = environment.bypassAuth;
  let http: HttpTestingController;
  let service: FavoritesService;

  afterEach(() => {
    environment.bypassAuth = originalBypass;
    tearDownTestBed(http);
  });

  it('B6.1: without a session tracking completes silently', () => {
    setUp();
    loadFavorites();
    const emissions = observe(service.favorites$);

    expect(skippedOutcome()).toEqual(SKIPPED);
    expect(emissions.values.length).toBe(1);
  });

  it('B6.2: with a session it tracks and then reloads favorites', () => {
    setUp(TOKEN);
    const outcome = observe(service.trackPokemonSearch(SEARCH));
    const req = takeRequest(http, 'POST', TRACK_URL);
    expect(sentBody(req)).toEqual(SEARCH);
    expect(openRequests(http)).toEqual([]);

    respond(req, { id: 1, ...SEARCH });
    respond(takeRequest(http, 'GET', FAVORITES_URL), [FAVORITE]);
    expect(outcome.values.length).toBe(1);
    expect(service.getTopFavorites()[0].name).toBe(SEARCH.pokemon_name);
  });

  it('B6.3: the session is read on subscription, across login and logout', () => {
    setUp();
    const auth = TestBed.inject(Auth);
    const request = service.trackPokemonSearch(SEARCH);

    auth.login({ email: USER.email }).subscribe();
    respond(takeRequest(http, 'POST', `${environment.apiUrl}/login/json`), {
      access_token: TOKEN,
      token_type: 'bearer',
      user: USER,
    });
    observe(request);
    expect(openRequests(http)).toEqual([`POST ${TRACK_URL}`]);

    auth.logout();
    observe(request);
    expect(openRequests(http)).toEqual([]);
  });

  for (const bypass of [true, false]) {
    it(`B6.4: only Auth.isAuthenticated decides (bypassAuth ${bypass})`, () => {
      environment.bypassAuth = bypass;
      setUp();
      const signedIn = spyOn(TestBed.inject(Auth), 'isAuthenticated');

      signedIn.and.returnValue(true);
      observe(service.trackPokemonSearch(SEARCH));
      expect(openRequests(http)).toEqual([`POST ${TRACK_URL}`]);

      localStorage.setItem('token', TOKEN);
      signedIn.and.returnValue(false);
      expect(skippedOutcome()).toEqual(SKIPPED);
    });
  }

  it('B6.5: the service adds no Authorization header of its own', () => {
    setUp(TOKEN);
    localStorage.setItem('access_token', 'stale');
    expect(authHeaders()).toEqual([null, null, null]);
  });

  it('B6.6: authInterceptor adds the token to every request', () => {
    setUp(TOKEN, [
      provideHttpClient(withInterceptors([authInterceptor])),
      provideHttpClientTesting(),
    ]);
    const bearer = `Bearer ${TOKEN}`;
    expect(authHeaders()).toEqual([bearer, bearer, bearer]);
  });

  it('B6.7: a failed POST propagates and does not reload favorites', () => {
    setUp(TOKEN);
    const outcome = observe(service.trackPokemonSearch(SEARCH));
    reject(takeRequest(http, 'POST', TRACK_URL));
    expect(outcome.error).toBeDefined();
    expect(openRequests(http)).toEqual([]);
  });

  it('B6.8: /pokemon without a session lists Pokémon and tracks nothing', async () => {
    setUp();
    const view = createPage(http, PokemonComponent);
    await view.settle();
    expect(all(view.root, '.pokemon-grid a.pokemon-card').length).toBe(20);
    expect(openRequests(http)).toEqual([]);
    view.fixture.destroy();
  });

  function setUp(
    token?: string,
    extra: Parameters<typeof setUpTestBed>[0] = [],
  ): void {
    http = setUpTestBed(extra);
    if (token) {
      localStorage.setItem('token', token);
    }
    TestBed.inject(Auth);
    if (token) {
      respond(
        takeRequest(http, 'GET', `${environment.apiUrl}/user/profile`),
        USER,
      );
    }
    service = TestBed.inject(FavoritesService);
  }

  function loadFavorites(): void {
    observe(service.loadSmartFavorites());
    respond(takeRequest(http, 'GET', FAVORITES_URL), [FAVORITE]);
  }

  function skippedOutcome(): object {
    const { values, error, completed } = observe(
      service.trackPokemonSearch(SEARCH),
    );
    return { requests: openRequests(http), values, error, completed };
  }

  function authHeaders(): Array<string | null | undefined> {
    observe(service.loadSmartFavorites());
    observe(service.trackPokemonSearch(SEARCH));
    observe(service.getSearchHistory());
    return [
      takeRequest(http, 'GET', FAVORITES_URL),
      takeRequest(http, 'POST', TRACK_URL),
      takeRequest(http, 'GET', HISTORY_URL),
    ].map((req) => req?.request.headers.get('Authorization'));
  }
});
