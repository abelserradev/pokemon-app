import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { provideZoneChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { Pokemon } from '../../models/pokemon.model';
import { PokemonCacheService } from '../../services/pokemon-cache.service';

const FALLBACK_TITLE = 'Detalle de Pokémon | Battle Pokemon';

describe('PokemonDetail S8.4 document title', () => {
  let httpMock: HttpTestingController;
  let harness: RouterTestingHarness;
  let originalTitle: string;

  beforeEach(async () => {
    localStorage.clear();
    spyOn(window, 'setInterval').and.returnValue(0 as unknown as number);
    originalTitle = document.title;
    document.title = 'karma';

    await TestBed.configureTestingModule({
      providers: [
        provideZoneChangeDetection({ eventCoalescing: true }),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(routes),
      ],
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    httpMock
      .match(() => true)
      .filter((req) => !req.cancelled)
      .forEach((req) => req.flush({}, { status: 404, statusText: 'drained' }));
    document.title = originalTitle;
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('S8.4: a loaded detail uses the pokemon name as title', async () => {
    await open('/pokemon/25');
    answer(25, 'pikachu');
    await settle();

    expect(heading()).toBe('Pikachu');
    expect(document.title).toBe('Pikachu | Battle Pokemon');
  });

  it('S8.4: a hyphenated name matches the heading text', async () => {
    await open('/pokemon/122');
    answer(122, 'mr-mime');
    await settle();

    // Angular's titlecase pipe only capitalizes after whitespace.
    expect(heading()).toBe('Mr-mime');
    expect(document.title).toBe(`${heading()} | Battle Pokemon`);
  });

  it('S8.4: a cached detail resolved synchronously keeps the pokemon title', async () => {
    TestBed.inject(PokemonCacheService).setDetail(makePokemon(25, 'pikachu'));

    await open('/pokemon/25');
    await settle();

    expect(heading()).toBe('Pikachu');
    expect(document.title).toBe('Pikachu | Battle Pokemon');
  });

  it('S8.4: moving to another cached id updates the title', async () => {
    const cache = TestBed.inject(PokemonCacheService);
    cache.setDetail(makePokemon(25, 'pikachu'));
    cache.setDetail(makePokemon(1, 'bulbasaur'));
    await open('/pokemon/25');
    await settle();

    await open('/pokemon/1');
    await settle();

    expect(document.title).toBe('Bulbasaur | Battle Pokemon');
  });

  it('S8.4: a failed load keeps the generic detail title', async () => {
    await open('/pokemon/999999');
    fail404(999999);
    await settle();

    expect(document.title).toBe(FALLBACK_TITLE);
  });

  it('S8.4: a failure after a loaded detail drops the previous name', async () => {
    await open('/pokemon/25');
    answer(25, 'pikachu');
    await settle();
    expect(document.title).toBe('Pikachu | Battle Pokemon');

    await open('/pokemon/999999');
    fail404(999999);
    await settle();

    expect(document.title).toBe(FALLBACK_TITLE);
  });

  it('S8.4: an invalid id keeps the generic detail title', async () => {
    await open('/pokemon/abc');
    await settle();

    expect(document.title).toBe(FALLBACK_TITLE);
  });

  it('S8.4: a late response for a previous id does not change the title', async () => {
    await open('/pokemon/25');
    const late = pending(25);
    expect(late.length).toBeGreaterThan(0);

    await open('/pokemon/1');
    answer(1, 'bulbasaur');
    await settle();

    late
      .filter((req) => !req.cancelled)
      .forEach((req) => req.flush(makePokemon(25, 'pikachu')));
    await settle();

    expect(document.title).toBe('Bulbasaur | Battle Pokemon');
  });

  async function open(url: string): Promise<void> {
    await harness.navigateByUrl(url);
    harness.detectChanges();
  }

  async function settle(): Promise<void> {
    harness.detectChanges();
    await harness.fixture.whenStable();
    // Allows implementations that defer the title past the router's own update.
    await new Promise((resolve) => setTimeout(resolve));
    harness.detectChanges();
  }

  function pending(id: number): TestRequest[] {
    const pattern = new RegExp(`/pokemon/${id}/?$`);
    return httpMock.match((req) => pattern.test(req.url));
  }

  function answer(id: number, name: string): void {
    pending(id).forEach((req) => req.flush(makePokemon(id, name)));
  }

  function fail404(id: number): void {
    pending(id).forEach((req) =>
      req.flush('missing', { status: 404, statusText: 'Not Found' }),
    );
  }

  function heading(): string {
    const root = harness.routeNativeElement as HTMLElement;
    return (root.querySelector('h1')?.textContent ?? '').trim();
  }
});

function makePokemon(id: number, name: string): Pokemon {
  const sprite = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
  return {
    id,
    name,
    height: 4,
    weight: 60,
    sprites: {
      front_default: sprite,
      front_shiny: sprite,
      other: { 'official-artwork': { front_default: sprite } },
    },
    types: [{ type: { name: 'electric' } }],
    abilities: [{ ability: { name: 'static' }, is_hidden: false }],
    stats: [{ base_stat: 35, stat: { name: 'hp' } }],
  };
}
