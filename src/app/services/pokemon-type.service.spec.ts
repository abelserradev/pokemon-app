import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import {
  PokemonTypeService,
  TYPE_REQUEST_TIMEOUT_MS,
} from './pokemon-type.service';

const POKEAPI = 'https://pokeapi.co/api/v2';

const named = (...names: string[]) =>
  names.map((name) => ({ name, url: `${POKEAPI}/type/1/` }));

const entry = (id: number | string) => ({
  slot: 1,
  pokemon: { name: `p-${id}`, url: `${POKEAPI}/pokemon/${id}/` },
});

const RELATIONS = {
  double_damage_from: named('water', 'rock'),
  half_damage_from: named('grass'),
  no_damage_from: [],
};

describe('PokemonTypeService', () => {
  let service: PokemonTypeService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PokemonTypeService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function load(slug: string, body: object | null) {
    const result = firstValueFrom(service.getType(slug));
    http.expectOne(`${POKEAPI}/type/${slug}`).flush(body);
    return result;
  }

  it('S7.2: maps unique sorted ids and incoming damage relations', async () => {
    const data = await load('fire', {
      pokemon: [entry(10034), entry(6), entry(4), entry(6)],
      damage_relations: RELATIONS,
    });

    expect(data).toEqual({
      slug: 'fire',
      pokemonIds: [4, 6, 10034],
      hasDamageRelations: true,
      damageFrom: { double: ['water', 'rock'], half: ['grass'], none: [] },
    });
  });

  it('S7.2: skips entries without a valid id', async () => {
    const data = await load('fire', {
      pokemon: [entry('abc'), entry(0), null, {}, entry(5)],
      damage_relations: RELATIONS,
    });

    expect(data.pokemonIds).toEqual([5]);
  });

  it('S7.3: shares one request between concurrent and later callers', async () => {
    const first = firstValueFrom(service.getType('water'));
    const second = firstValueFrom(service.getType('water'));
    http
      .expectOne(`${POKEAPI}/type/water`)
      .flush({ pokemon: [entry(7)], damage_relations: RELATIONS });

    const third = await firstValueFrom(service.getType('water'));

    expect(await first).toBe(third);
    expect(await second).toBe(third);
  });

  it('S7.7: an HTTP failure is evicted so the next call retries', async () => {
    const failed = firstValueFrom(service.getType('fire'));
    http
      .expectOne(`${POKEAPI}/type/fire`)
      .flush('boom', { status: 500, statusText: 'Server Error' });
    await expectAsync(failed).toBeRejected();

    const data = await load('fire', {
      pokemon: [entry(4)],
      damage_relations: RELATIONS,
    });
    expect(data.pokemonIds).toEqual([4]);
  });

  it('S7.7: a failure is evicted even after the caller unsubscribed', () => {
    service.getType('fire').subscribe().unsubscribe();
    http
      .expectOne(`${POKEAPI}/type/fire`)
      .flush('boom', { status: 500, statusText: 'Server Error' });

    let retried = false;
    service.getType('fire').subscribe(() => (retried = true));
    http.expectOne(`${POKEAPI}/type/fire`).flush({ pokemon: [] });

    expect(retried).toBeTrue();
  });

  it('S7.7: responses without the pokemon array fail and are not cached', async () => {
    for (const body of [{}, { pokemon: 'nope' }, null]) {
      await expectAsync(load('fire', body)).toBeRejectedWithError(/Malformed/);
    }
  });

  it('S7.7: missing damage relations keep the ids usable and are refetched later', async () => {
    const data = await load('ghost', { pokemon: [entry(92)] });

    expect(data.pokemonIds).toEqual([92]);
    expect(data.hasDamageRelations).toBeFalse();
    expect(data.damageFrom).toEqual({ double: [], half: [], none: [] });

    const partial = await load('ghost', {
      pokemon: [],
      damage_relations: { double_damage_from: named('dark') },
    });
    expect(partial.hasDamageRelations).toBeFalse();
    expect(partial.damageFrom.double).toEqual([]);
  });

  it('S7.7: a request that hangs times out and is evicted', fakeAsync(() => {
    let failed = false;
    service.getType('ice').subscribe({ error: () => (failed = true) });
    const hung = http.expectOne(`${POKEAPI}/type/ice`);

    tick(TYPE_REQUEST_TIMEOUT_MS);

    expect(failed).toBeTrue();
    expect(hung.cancelled).toBeTrue();
    service.getType('ice').subscribe();
    http.expectOne(`${POKEAPI}/type/ice`).flush({ pokemon: [] });
  }));

  it('S7.20: unknown types fail without any request', async () => {
    await expectAsync(
      firstValueFrom(service.getType('../pokemon')),
    ).toBeRejectedWithError(/Unknown/);
    http.expectNone(() => true);
  });
});
