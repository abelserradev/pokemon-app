import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest
} from '@angular/common/http/testing';
import { Component, provideZoneChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../../environments/environment';
import { authGuard } from '../../guards/auth.guard';
import { Pokemon } from '../../models/pokemon.model';
import { Team } from './team';

const POKEAPI = 'https://pokeapi.co/api/v2';
const POKEAPI_COUNT = 1351;
const ART_HOST = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon';
const TEAM_URL = `${environment.apiUrl}/pokemon/team`;

@Component({ standalone: true, template: 'login' })
class LoginStub {}

describe('Team S5i query pokemon with a session', () => {
  let httpMock: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem('token', 'session-token');
    spyOn(window, 'setInterval').and.returnValue(0 as unknown as number);

    await TestBed.configureTestingModule({
      providers: [
        provideZoneChangeDetection({ eventCoalescing: true }),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'login', component: LoginStub },
          { path: 'equipo', component: Team, canActivate: [authGuard] }
        ])
      ]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    drainOutstandingRequests();
    httpMock.verify();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('S5i: /equipo?pokemon=pikachu with a session shows pikachu and Agregar al Equipo', async () => {
    await harness.navigateByUrl('/equipo?pokemon=pikachu');
    harness.detectChanges();
    await settleHttp();

    const text = ((harness.routeNativeElement as HTMLElement).textContent || '').replace(/\s+/g, ' ');
    expect(text.toLowerCase()).toContain('pikachu');

    const add = findButton('Agregar al Equipo');
    expect(add).withContext('button Agregar al Equipo after opening the team query').toBeTruthy();
  });

  async function settleHttp(): Promise<void> {
    for (let round = 0; round < 60; round++) {
      harness.detectChanges();
      const pending = httpMock.match(() => true);
      if (pending.length === 0) {
        await Promise.resolve();
        await harness.fixture.whenStable();
        harness.detectChanges();
        const later = httpMock.match(() => true);
        if (later.length === 0) {
          return;
        }
        later.forEach((req) => respond(req));
        await Promise.resolve();
        await harness.fixture.whenStable();
        continue;
      }

      pending.forEach((req) => respond(req));
      await Promise.resolve();
      await harness.fixture.whenStable();
    }

    throw new Error('HTTP traffic did not settle');
  }

  function respond(req: TestRequest): void {
    const url = req.request.url;

    if (req.request.method === 'GET' && url.startsWith(TEAM_URL) && !url.includes('/team/')) {
      req.flush([]);
      return;
    }

    if (req.request.method === 'GET' && url.includes('/user/profile')) {
      req.flush({
        id: 1,
        email: 'qa@gmail.com',
        created_at: '',
        is_active: true
      });
      return;
    }

    if (req.request.method === 'GET' && url.includes('/favorites/')) {
      req.flush([]);
      return;
    }

    if (req.request.method === 'POST' && url.includes('/search/track')) {
      req.flush('ignored', { status: 500, statusText: 'track skipped' });
      return;
    }

    if (/\/pokemon\?limit=1$/.test(url)) {
      req.flush({
        count: POKEAPI_COUNT,
        next: null,
        previous: null,
        results: [{ name: 'bulbasaur', url: `${POKEAPI}/pokemon/1/` }]
      });
      return;
    }

    if (/\/pokemon\?limit=\d+$/.test(url)) {
      req.flush({
        count: POKEAPI_COUNT,
        next: null,
        previous: null,
        results: [
          { name: 'pikachu', url: `${POKEAPI}/pokemon/25/` },
          { name: 'venusaur-mega', url: `${POKEAPI}/pokemon/10033/` }
        ]
      });
      return;
    }

    if (/\/pokemon\/pikachu\/?$/.test(url) || /\/pokemon\/25\/?$/.test(url)) {
      req.flush(makePikachu());
      return;
    }

    fail(`Unexpected HTTP ${req.request.method} ${url}`);
  }

  function drainOutstandingRequests(): void {
    httpMock.match(() => true).forEach((req) => {
      if (req.request.method === 'POST') {
        req.flush('ignored', { status: 500, statusText: 'drained' });
        return;
      }
      req.flush([]);
    });
  }

  function findButton(label: string): HTMLButtonElement | undefined {
    const root = harness.routeNativeElement as HTMLElement;
    const buttons = Array.from(root.querySelectorAll('button')) as HTMLButtonElement[];
    return buttons.find((button) => (button.textContent || '').replace(/\s+/g, ' ').trim() === label);
  }
});

function makePikachu(): Pokemon {
  return {
    id: 25,
    name: 'pikachu',
    height: 4,
    weight: 60,
    sprites: {
      front_default: `${ART_HOST}/25.png`,
      front_shiny: `${ART_HOST}/shiny/25.png`,
      other: {
        'official-artwork': {
          front_default: `${ART_HOST}/other/official-artwork/25.png`
        }
      }
    },
    types: [{ type: { name: 'electric' } }],
    abilities: [
      { ability: { name: 'static' }, is_hidden: false },
      { ability: { name: 'lightning-rod' }, is_hidden: true }
    ],
    stats: [
      { base_stat: 35, stat: { name: 'hp' } },
      { base_stat: 55, stat: { name: 'attack' } },
      { base_stat: 40, stat: { name: 'defense' } },
      { base_stat: 50, stat: { name: 'special-attack' } },
      { base_stat: 50, stat: { name: 'special-defense' } },
      { base_stat: 90, stat: { name: 'speed' } }
    ]
  };
}
