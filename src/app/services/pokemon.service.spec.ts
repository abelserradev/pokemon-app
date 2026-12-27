import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PokemonService } from './pokemon.service';

const POKEAPI = 'https://pokeapi.co/api/v2';
const POKEAPI_COUNT = 1351;

describe('PokemonService suggestion ids from catalog URLs', () => {
  let service: PokemonService;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    spyOn(window, 'setInterval').and.returnValue(0 as unknown as number);

    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });

    httpMock = TestBed.inject(HttpTestingController);
    service = TestBed.inject(PokemonService);
    await settleCatalog();
  });

  afterEach(() => {
    httpMock.match(() => true).forEach((req) => req.flush({}));
    httpMock.verify();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('S2a: venusaur-mega keeps the id from the last URL segment, #10033', () => {
    const hits = service.searchPokemon('venusaur-mega', 8);
    const mega = hits.find((entry) => entry.name === 'venusaur-mega');

    expect(mega).withContext('catalog should include venusaur-mega').toBeTruthy();
    expect(mega!.id).toBe(10033);
  });

  it('S2c: pikachu keeps its national id #25 from the catalog URL', () => {
    const hits = service.searchPokemon('pikachu', 8);
    const pikachu = hits.find((entry) => entry.name === 'pikachu');

    expect(pikachu).withContext('catalog should include pikachu').toBeTruthy();
    expect(pikachu!.id).toBe(25);
  });

  async function settleCatalog(): Promise<void> {
    for (let round = 0; round < 20; round++) {
      const pending = httpMock.match(() => true);
      if (pending.length === 0) {
        await Promise.resolve();
        const later = httpMock.match(() => true);
        if (later.length === 0 && service.searchPokemon('pikachu', 1).length > 0) {
          return;
        }
        later.forEach((req) => respond(req));
        continue;
      }
      pending.forEach((req) => respond(req));
      await Promise.resolve();
    }

    throw new Error('catalog HTTP did not settle');
  }

  function respond(req: TestRequest): void {
    const url = req.request.url;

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
        results: catalogResults()
      });
      return;
    }

    fail(`Unexpected HTTP ${req.request.method} ${url}`);
  }

  function catalogResults(): Array<{ name: string; url: string }> {
    const results: Array<{ name: string; url: string }> = [];
    for (let id = 1; id <= 30; id++) {
      results.push({
        name: id === 25 ? 'pikachu' : `species-${id}`,
        url: `${POKEAPI}/pokemon/${id}/`
      });
    }
    results.push({
      name: 'venusaur-mega',
      url: `${POKEAPI}/pokemon/10033/`
    });
    return results;
  }
});
