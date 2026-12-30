import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { pokemonFixture } from '../testing/pokeapi.fixtures';
import { PokemonService } from './pokemon.service';

const url = (id: number) => `https://pokeapi.co/api/v2/pokemon/${id}`;

describe('PokemonService evictPokemonRequest', () => {
  let service: PokemonService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    spyOn(window, 'setInterval').and.returnValue(0 as unknown as number);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PokemonService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http
      .match(() => true)
      .forEach((req) => req.flush({}, { status: 404, statusText: 'drained' }));
    localStorage.clear();
  });

  it('S16d: the next lookup after an eviction starts a new request', () => {
    const hung = service.getPokemonById(26);
    hung.subscribe().unsubscribe();
    http.expectOne(url(26));

    service.evictPokemonRequest(26, hung);
    let name = '';
    service.getPokemonById(26).subscribe((pokemon) => (name = pokemon.name));
    http.expectOne(url(26)).flush(pokemonFixture('raichu/26'));

    expect(name).toBe('raichu');
  });

  it('S16d: other subscribers of the evicted request still get its answer', () => {
    const shared = service.getPokemonById(26);
    let received = 0;
    shared.subscribe((pokemon) => (received = pokemon.id));

    service.evictPokemonRequest(26, shared);
    http.expectOne(url(26)).flush(pokemonFixture('raichu/26'));

    expect(received).toBe(26);
  });

  it('S16d: a late answer is served from the durable cache', () => {
    const hung = service.getPokemonById(26);
    hung.subscribe();
    service.evictPokemonRequest(26, hung);
    http.expectOne(url(26)).flush(pokemonFixture('raichu/26'));

    let received = 0;
    service.getPokemonById(26).subscribe((pokemon) => (received = pokemon.id));
    http.expectNone(url(26));
    expect(received).toBe(26);
  });

  it('S16d: newer entries and other ids are kept', () => {
    const stale = service.getPokemonById(26);
    const other = service.getPokemonById(25);
    service.evictPokemonRequest(26, stale);
    const fresh = service.getPokemonById(26);

    service.evictPokemonRequest(26, stale);

    expect(service.getPokemonById(26)).toBe(fresh);
    expect(service.getPokemonById(25)).toBe(other);
  });
});
