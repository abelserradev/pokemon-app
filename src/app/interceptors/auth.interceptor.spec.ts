import {
  HttpClient,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { environment } from '../../environments/environment';
import { Auth } from '../services/auth';
import { FavoritesService } from '../services/favorites.service';
import { PokemonTeamsService } from '../services/pokemon-team-service';
import { TeamService } from '../services/team.service';
import { TrainingService } from '../services/training.service';
import { authInterceptor } from './auth.interceptor';

const API = environment.apiUrl;
const TOKEN = 'test-token';
const ignore = { error: () => undefined };
const POKEAPI_URL = 'https://pokeapi.co/api/v2/pokemon-species/25';

describe('authInterceptor S14 token scope', () => {
  const originalBypass = environment.bypassAuth;
  let client: HttpClient;
  let http: HttpTestingController;
  let navigate: jasmine.Spy;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('token', TOKEN);
    environment.bypassAuth = false;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    client = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
  });

  afterEach(() => {
    http.verify();
    environment.bypassAuth = originalBypass;
    localStorage.clear();
  });

  it('S14a: requests to the own API carry the token', () => {
    for (const url of [API, `${API}/pokemon/teams`, `${API}?page=1`]) {
      expect(authHeaderFor(url)).withContext(url).toBe(`Bearer ${TOKEN}`);
    }
  });

  it('S14a: without a stored token no header is added', () => {
    localStorage.removeItem('token');
    expect(authHeaderFor(`${API}/pokemon/teams`)).toBeNull();
  });

  it('S14a: PokeAPI and other hosts never receive the token', () => {
    for (const url of [
      POKEAPI_URL,
      'https://example.com/data',
      '/assets/x.json',
    ]) {
      expect(authHeaderFor(url)).withContext(url).toBeNull();
    }
  });

  it('S14a: lookalike prefixes and embedded API URLs get no token', () => {
    const lookalikes = [
      `${API}evil/teams`,
      `${API}-v2/teams`,
      `${API}.example.com/teams`,
      `https://example.com/?next=${API}/pokemon`,
      `https://example.com/${API}/pokemon`,
    ];
    for (const url of lookalikes) {
      expect(authHeaderFor(url)).withContext(url).toBeNull();
    }
  });

  it('S14a: every service of the own API still sends the token', () => {
    TestBed.inject(PokemonTeamsService).loadTeams().subscribe(ignore);
    TestBed.inject(TeamService).loadTeam().subscribe(ignore);
    TestBed.inject(TrainingService).loadTrainingSessions().subscribe(ignore);
    TestBed.inject(FavoritesService).loadSmartFavorites().subscribe(ignore);
    TestBed.inject(Auth).getUserProfile().subscribe(ignore);
    const requests = http.match(() => true);
    expect(requests.length).toBeGreaterThanOrEqual(5);
    for (const req of requests) {
      expect(req.request.headers.get('Authorization'))
        .withContext(req.request.url)
        .toBe(`Bearer ${TOKEN}`);
      req.flush([]);
    }
  });

  it('S14b: a 401 from an external host keeps the session', () => {
    for (const url of [POKEAPI_URL, `${API}evil/teams`]) {
      expect(failWith(url, 401)).toBe(401);
      expect(localStorage.getItem('token')).withContext(url).toBe(TOKEN);
      expect(navigate).withContext(url).not.toHaveBeenCalled();
    }
  });

  it('S14b: a 401 from the own API clears the token and goes to login', () => {
    spyOnProperty(TestBed.inject(Router), 'url').and.returnValue('/equipos');
    expect(failWith(`${API}/pokemon/teams`, 401)).toBe(401);
    expect(localStorage.getItem('token')).toBeNull();
    expect(navigate).toHaveBeenCalledOnceWith(['/login'], {
      queryParams: { returnUrl: '/equipos' },
    });
  });

  it('S14b: other errors and bypassAuth keep the session', () => {
    expect(failWith(`${API}/pokemon/teams`, 500)).toBe(500);
    environment.bypassAuth = true;
    expect(failWith(`${API}/pokemon/teams`, 401)).toBe(401);
    expect(localStorage.getItem('token')).toBe(TOKEN);
    expect(navigate).not.toHaveBeenCalled();
  });

  function authHeaderFor(url: string): string | null {
    client.get(url).subscribe();
    const req = http.expectOne(url);
    req.flush({});
    return req.request.headers.get('Authorization');
  }

  function failWith(url: string, status: number): number | undefined {
    let received: number | undefined;
    client.get(url).subscribe({
      error: (err: HttpErrorResponse) => (received = err.status),
    });
    http.expectOne(url).flush({}, { status, statusText: 'Error' });
    return received;
  }
});
