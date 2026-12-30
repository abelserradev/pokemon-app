import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Observable, firstValueFrom } from 'rxjs';
import {
  PokeapiResourceService,
  RESOURCE_REQUEST_TIMEOUT_MS,
  resourceId,
} from './pokeapi-resource.service';

const POKEAPI = 'https://pokeapi.co/api/v2';
const ref = (resource: string, id: number, name = `n${id}`) => ({
  name,
  url: `${POKEAPI}/${resource}/${id}/`,
});
const SERVER_ERROR = { status: 500, statusText: 'Server Error' };

const SPECIES = {
  id: 37,
  name: 'vulpix',
  flavor_text_entries: [{ flavor_text: 'unused' }],
  evolution_chain: { url: `${POKEAPI}/evolution-chain/15/` },
  varieties: [{ is_default: true, pokemon: ref('pokemon', 37, 'vulpix') }],
};
const leaf = (details: unknown[] = []) => ({
  species: ref('pokemon-species', 38, 'ninetales'),
  evolution_details: details,
  evolves_to: [],
});
const FORM = {
  id: 10205,
  name: 'vulpix-alola',
  pokemon: ref('pokemon', 10103, 'vulpix-alola'),
};

describe('PokeapiResourceService', () => {
  let service: PokeapiResourceService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PokeapiResourceService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function load<T>(
    request: Observable<T>,
    path: string,
    body: object | null,
  ): Promise<T> {
    const result = firstValueFrom(request);
    http.expectOne(`${POKEAPI}/${path}`).flush(body);
    return result;
  }

  it('C.4: keeps only the species fields in use', async () => {
    expect(
      await load(service.getSpecies(37), 'pokemon-species/37', SPECIES),
    ).toEqual({
      id: 37,
      name: 'vulpix',
      evolutionChainId: 15,
      varieties: [{ isDefault: true, pokemon: { id: 37, name: 'vulpix' } }],
    });
  });

  it('S9.9: a species may have no evolution chain', async () => {
    const species = await load(service.getSpecies(37), 'pokemon-species/37', {
      ...SPECIES,
      evolution_chain: null,
    });
    expect(species.evolutionChainId).toBeNull();
  });

  it('S9.10: trims evolution details and preserves a zero stat comparison', async () => {
    const chain = {
      id: 15,
      chain: {
        species: ref('pokemon-species', 37, 'vulpix'),
        evolution_details: [],
        evolves_to: [
          leaf([
            {
              is_default: true,
              version_group: ref('version-group', 1),
              trigger: ref('evolution-trigger', 3, 'use-item'),
              item: ref('item', 885, 'ice-stone'),
              held_item: null,
              min_level: null,
              relative_physical_stats: 0,
              time_of_day: 'day',
              turn_upside_down: false,
              required_pokemon_form: ref('pokemon-form', 10205, 'vulpix-alola'),
              evolved_pokemon_form: null,
            },
          ]),
        ],
      },
    };
    expect(
      await load(service.getEvolutionChain(15), 'evolution-chain/15', chain),
    ).toEqual({
      id: 15,
      chain: {
        species: { id: 37, name: 'vulpix' },
        details: [],
        evolvesTo: [
          {
            species: { id: 38, name: 'ninetales' },
            details: [
              {
                is_default: true,
                trigger: 'use-item',
                item: 'ice-stone',
                relative_physical_stats: 0,
                time_of_day: 'day',
                required_pokemon_form: { id: 10205, name: 'vulpix-alola' },
              },
            ],
            evolvesTo: [],
          },
        ],
      },
    });
  });

  it('S11.5: maps form triggers and skips unusable ones', async () => {
    const form = await load(service.getForm(10205), 'pokemon-form/10205', {
      ...FORM,
      trigger_conditions: [
        {
          trigger: 'ability',
          name: 'zen-mode',
          url: 'x',
          base_form: ref('pokemon-form', 1, 'base-form'),
        },
        { trigger: 'gigantamax-factor' },
        {},
        null,
      ],
    });
    expect(form).toEqual({
      id: 10205,
      name: 'vulpix-alola',
      pokemon: { id: 10103, name: 'vulpix-alola' },
      triggers: [
        { trigger: 'ability', name: 'zen-mode', baseForm: 'base-form' },
        { trigger: 'gigantamax-factor' },
      ],
    });
  });

  it('S11.6: a form without trigger_conditions has none', async () => {
    expect(
      (await load(service.getForm(10205), 'pokemon-form/10205', FORM)).triggers,
    ).toEqual([]);
  });

  it('C.4: concurrent and later callers share one request per resource', async () => {
    const first = firstValueFrom(service.getSpecies(37));
    const second = firstValueFrom(service.getSpecies(37));
    http.expectOne(`${POKEAPI}/pokemon-species/37`).flush(SPECIES);

    expect(await first).toBe(await second);
    expect(await firstValueFrom(service.getSpecies(37))).toBe(await first);
    await load(service.getForm(37), 'pokemon-form/37', FORM);
  });

  it('C.2: failures are evicted, even after the caller left', () => {
    service.getSpecies(37).subscribe().unsubscribe();
    http.expectOne(`${POKEAPI}/pokemon-species/37`).flush('boom', SERVER_ERROR);

    let loaded = false;
    service.getSpecies(37).subscribe(() => (loaded = true));
    http.expectOne(`${POKEAPI}/pokemon-species/37`).flush(SPECIES);
    expect(loaded).toBeTrue();
  });

  it('C.1: malformed responses fail and are not cached', async () => {
    const cases: Array<
      [() => Observable<unknown>, string, Array<object | null>]
    > = [
      [
        () => service.getSpecies(37),
        'pokemon-species/37',
        [
          null,
          [],
          {},
          { ...SPECIES, varieties: 'x' },
          { ...SPECIES, varieties: [null] },
          { ...SPECIES, evolution_chain: {} },
        ],
      ],
      [
        () => service.getEvolutionChain(15),
        'evolution-chain/15',
        [
          {},
          { chain: leaf([null]) },
          { chain: leaf([{ evolved_pokemon_form: { name: 'x' } }]) },
          { chain: { ...leaf(), evolves_to: 3 } },
        ],
      ],
      [
        () => service.getForm(10205),
        'pokemon-form/10205',
        [{}, { ...FORM, pokemon: null }, { ...FORM, trigger_conditions: {} }],
      ],
    ];
    for (const [request, path, bodies] of cases) {
      for (const body of bodies) {
        await expectAsync(load(request(), path, body)).toBeRejectedWithError(
          /Malformed/,
        );
      }
    }
  });

  it('C.2: a hung request times out and can be retried', fakeAsync(() => {
    let failed = false;
    service.getForm(10205).subscribe({ error: () => (failed = true) });
    const hung = http.expectOne(`${POKEAPI}/pokemon-form/10205`);
    tick(RESOURCE_REQUEST_TIMEOUT_MS);
    expect(failed).toBeTrue();
    expect(hung.cancelled).toBeTrue();

    service.getForm(10205).subscribe();
    http.expectOne(`${POKEAPI}/pokemon-form/10205`).flush(FORM);
  }));

  it('C.4: only positive integer ids reach the URL', async () => {
    for (const id of [0, -1, 1.5, NaN]) {
      await expectAsync(
        firstValueFrom(service.getSpecies(id)),
      ).toBeRejectedWithError(/Invalid/);
    }
    http.expectNone(() => true);
    expect(
      resourceId('https://mirror.example/api/v2/pokemon-species/25/'),
    ).toBe(25);
    expect(resourceId(`${POKEAPI}/pokemon/7`)).toBe(7);
    for (const url of [undefined, 5, '', '/pokemon/0/', '/pokemon/abc/']) {
      expect(resourceId(url)).toBeNull();
    }
  });
});
