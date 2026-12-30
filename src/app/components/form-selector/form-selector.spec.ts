import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Pokemon } from '../../models/pokemon.model';
import {
  byId,
  find,
  query,
  testProviders,
  text,
} from '../../testing/dom.fixtures';
import { FakePokeApi } from '../../testing/pokeapi-server.fixtures';
import { FormSelectorComponent } from './form-selector';

describe('FormSelectorComponent', () => {
  let fixture: ComponentFixture<FormSelectorComponent>;
  let api: FakePokeApi;
  let root: HTMLElement;

  beforeEach(() => {
    // A held request's timeout timer would keep whenStable() waiting.
    spyOn(window, 'setInterval').and.returnValue(0 as unknown as number);
    TestBed.configureTestingModule({ providers: testProviders() });
    api = new FakePokeApi(TestBed.inject(HttpTestingController));
    fixture = TestBed.createComponent(FormSelectorComponent);
    root = fixture.nativeElement;
  });

  afterEach(() => api.drain());

  function show(pokemon: Pokemon): Promise<void> {
    fixture.componentRef.setInput('pokemon', pokemon);
    return api.settle(fixture);
  }

  it('C.3: a late form response does not reopen the previous panel', async () => {
    api.hold('pokemon-form/10143');
    await show(api.pokemon(10043));
    expect(query(root, byId('forms-loading'))).not.toBeNull();

    await show(api.pokemon(150));
    api.release('pokemon-form/10143');
    await api.settle(fixture);

    expect(find(root, '[aria-current="page"]').getAttribute('href')).toBe(
      '/pokemon/150',
    );
    expect(query(root, byId('form-panel'))).toBeNull();
  });

  it('S11.9: a malformed form reference is an error', async () => {
    await show({
      ...api.pokemon(10043),
      forms: [{ name: 'mewtwo-mega-x', url: '' }],
    });
    expect(text(find(root, byId('forms-error')))).toContain(
      'No se pudieron cargar las formas.',
    );
  });

  it('S11.6: missing ability data reads as no abilities', async () => {
    await show({
      ...api.pokemon(10043),
      abilities: undefined as unknown as Pokemon['abilities'],
    });
    expect(query(root, byId('form-abilities-empty'))).not.toBeNull();
  });

  it('C.2: a successful retry is announced', async () => {
    api.fail('pokemon-form/10143');
    await show(api.pokemon(10043));
    api.heal('pokemon-form/10143');
    find(root, byId('forms-retry')).click();
    await api.settle(fixture);
    expect(text(find(root, byId('forms-announcement')))).toBe(
      'Formas cargadas.',
    );
  });

  it('S11.2: an in-scope form is requested alongside its species', async () => {
    api.hold('pokemon-species/150');
    await show(api.pokemon(10043));
    expect(api.calls('pokemon-form/')).toEqual(['pokemon-form/10143']);

    api.release('pokemon-species/150');
    await api.settle(fixture);
    expect(text(find(root, byId('form-conditions')))).toBe(
      'Llevar equipado: Mewtwonite X',
    );
    expect(api.calls('pokemon-form/').length).toBe(1);
  });

  it('S11.9: an early form failure is reported without a second request', async () => {
    api.hold('pokemon-species/150');
    api.fail('pokemon-form/10143');
    await show(api.pokemon(10043));
    expect(query(root, byId('forms-loading'))).not.toBeNull();

    api.release('pokemon-species/150');
    await api.settle(fixture);
    expect(query(root, byId('forms-error'))).not.toBeNull();
    expect(api.calls('pokemon-form/').length).toBe(1);
  });

  it('S11.8: an early form failure is ignored when the species has no forms', async () => {
    const species = api.species(150);
    species.varieties = species.varieties.filter((v) => v.is_default);
    api.fail('pokemon-form/10143');
    await show(api.pokemon(10043));
    expect(query(root, byId('forms-empty'))).not.toBeNull();
  });

  it('S11.7: out-of-scope forms are not prefetched', async () => {
    await show(api.pokemon(10099));
    expect(api.calls('pokemon-form/')).toEqual([]);
  });
});
