import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  all,
  byId,
  find,
  testProviders,
  text,
} from '../../testing/dom.fixtures';
import { FakePokeApi } from '../../testing/pokeapi-server.fixtures';
import { pokemonFixture } from '../../testing/pokeapi.fixtures';
import { Pokemon } from '../../models/pokemon.model';
import { EvolutionChainComponent } from './evolution-chain';

describe('EvolutionChainComponent', () => {
  let fixture: ComponentFixture<EvolutionChainComponent>;
  let api: FakePokeApi;
  let root: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: testProviders() });
    api = new FakePokeApi(TestBed.inject(HttpTestingController));
    fixture = TestBed.createComponent(EvolutionChainComponent);
    root = fixture.nativeElement;
  });

  afterEach(() => api.drain());

  function show(pokemon: Pokemon): Promise<void> {
    fixture.componentRef.setInput('pokemon', pokemon);
    return api.settle(fixture);
  }

  const ids = () =>
    all(root, byId('evolution-node')).map((n) =>
      Number(n.getAttribute('data-pokemon-id')),
    );

  it('C.3: switching input on the same instance drops the earlier chain', async () => {
    api.hold('evolution-chain/10');
    await show(api.pokemon(25));
    await show(api.pokemon(37));
    api.release('evolution-chain/10');
    await api.settle(fixture);
    expect(ids()).toEqual([37, 38]);
  });

  it('C.2: retrying an unresolved form refetches only that form', async () => {
    api.fail('pokemon-form/10206');
    await show(api.pokemon(10103));
    api.heal('pokemon-form/10206');
    api.requested = [];

    find(root, byId('evolution-retry')).click();
    await api.settle(fixture);

    expect(api.requested).toEqual(['pokemon-form/10206']);
    expect(ids()).toEqual([10103, 10104]);
  });

  it('C.1: a species reference without id is an error', async () => {
    await show({
      ...pokemonFixture('pikachu/25'),
      species: { name: 'pikachu', url: 'nope' },
    });
    expect(text(find(root, byId('evolution-error')))).toContain(
      'No se pudo cargar la evolución.',
    );
  });

  it('S9.3: only straight chains use the single-row layout', async () => {
    await show(api.pokemon(25));
    expect(find(root, byId('evolution-content')).classList).toContain(
      'evolution-tree--linear',
    );
    await show(api.pokemon(133));
    expect(find(root, byId('evolution-content')).classList).not.toContain(
      'evolution-tree--linear',
    );
  });

  it('C.2: an empty retry announces the specific message', async () => {
    api.fail('evolution-chain/113');
    await show(api.pokemon(222));
    api.heal('evolution-chain/113');
    find(root, byId('evolution-retry')).click();
    await api.settle(fixture);
    expect(text(find(root, byId('evolution-announcement')))).toBe(
      'Solo evoluciona su forma regional.',
    );
  });

  it('S9.12: links are named after the Pokémon and described by their origin', async () => {
    await show(api.pokemon(10103));
    const [first, second] = all(root, byId('evolution-link'));
    const ref = (link: HTMLElement, attr: string) => {
      const id = link.getAttribute(attr);
      return id ? text(document.getElementById(id)) : null;
    };
    expect(ref(first, 'aria-labelledby')).toBe('Vulpix de Alola');
    expect(ref(first, 'aria-describedby')).toBeNull();
    expect(ref(second, 'aria-labelledby')).toBe('Ninetales de Alola');
    expect(ref(second, 'aria-describedby')).toBe(
      'Evoluciona de Vulpix de Alola: Usar Piedra Hielo',
    );
    expect(text(find(second, byId('evolution-condition')))).toBe(
      'Usar Piedra Hielo',
    );
  });
});
