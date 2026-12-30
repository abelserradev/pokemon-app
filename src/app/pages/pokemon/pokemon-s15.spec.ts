import {
  HttpTestingController,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Pokemon } from '../../models/pokemon.model';
import {
  all,
  find,
  resetBrowserState,
  setValue,
  testProviders,
  text,
  tick,
} from '../../testing/dom.fixtures';
import { PokemonComponent } from './pokemon.component';

const POKEAPI = 'https://pokeapi.co/api/v2';
// Above 20 so the first filtered page is not served from the per-id cache.
const WATER_IDS = Array.from({ length: 30 }, (_, i) => 60 + i);

describe('PokemonComponent S15 paging view', () => {
  let fixture: ComponentFixture<PokemonComponent>;
  let http: HttpTestingController;
  let content: HTMLElement;
  let failDetails: boolean;
  let scrolled: Array<{ options: unknown; firstCard: number | undefined }>;
  let focusSpy: jasmine.Spy;

  beforeEach(async () => {
    resetBrowserState();
    failDetails = false;
    scrolled = [];
    TestBed.configureTestingModule({
      imports: [PokemonComponent],
      providers: testProviders(),
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PokemonComponent);
    await settle();

    content = find(root(), '.pokemon-content');
    (document.activeElement as HTMLElement | null)?.blur();
    spyOn(content, 'scrollIntoView').and.callFake((options?: unknown) => {
      scrolled.push({ options, firstCard: firstCard() });
    });
    focusSpy = spyOn(content, 'focus').and.callThrough();
  });

  afterEach(() => {
    http
      .match(() => true)
      .filter((req) => !req.cancelled)
      .forEach((req) => req.flush({}, { status: 500, statusText: 'drained' }));
    fixture.destroy();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('S15a: paging filtered results shows and focuses their start', async () => {
    await filterWater();

    await press(pageButton('2'));

    expectRevealed(WATER_IDS[20]);
    expect(content.getAttribute('aria-label')).toBe(
      'Resultados, página 2 de 2',
    );
  });

  it('S15a: paging unfiltered results works for fetched and cached pages', async () => {
    await press(pageButton('2'));
    expectRevealed(21);

    scrolled = [];
    const previous = pageButton('Anterior');
    await press(previous);
    expect(previous.isConnected)
      .withContext('cached page keeps the button')
      .toBeTrue();
    expectRevealed(1);
  });

  it('S15a: works when the click does not focus the button', async () => {
    find(root(), '.search-input').focus();

    pageButton('Siguiente').click();
    await settle();

    expectRevealed(21);
  });

  it('S15a: a page that fails to load still reveals the results area', async () => {
    failDetails = true;

    await press(pageButton('2'));

    expect(content.querySelector('.error')).not.toBeNull();
    expectRevealed(undefined);
    expect(content.getAttribute('aria-label')).toBe('Resultados');
  });

  it('S15a: waits for the new page before scrolling', async () => {
    pageButton('2').click();
    await tick(fixture);
    await tick(fixture);
    expect(scrolled).toEqual([]);

    await settle();
    expectRevealed(21);
  });

  it('S15a: leaves focus and view alone when the user moved on while loading', async () => {
    const button = pageButton('2');
    button.focus();
    button.click();
    await tick(fixture);
    const search = find(root(), '.search-input');
    search.focus();

    await settle();

    expect(firstCard()).toBe(21);
    expect(scrolled).toEqual([]);
    expect(document.activeElement).toBe(search);
  });

  it('S15a: an abandoned page change does not scroll', async () => {
    pageButton('2').click();
    await tick(fixture);
    void fixture.componentInstance.selectGeneration(2);

    await settle();

    expect(firstCard()).toBe(152);
    expect(scrolled).toEqual([]);
  });

  it('S15a: filtering, invalid pages and the current page do not scroll', async () => {
    await press(pageButton('1'));
    await fixture.componentInstance.changePage(0);
    await fixture.componentInstance.changePage(99);
    await filterWater();

    expect(scrolled).toEqual([]);
    expect(focusSpy).not.toHaveBeenCalled();
  });

  function expectRevealed(first: number | undefined): void {
    expect(scrolled).toEqual([
      { options: { block: 'start' }, firstCard: first },
    ]);
    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
    expect(document.activeElement).toBe(content);
  }

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function firstCard(): number | undefined {
    const card = root().querySelector('.pokemon-grid a.pokemon-card');
    return card
      ? Number(card.getAttribute('href')?.split('/').pop())
      : undefined;
  }

  function pageButton(label: string): HTMLElement {
    const button = all(root(), '.pagination button').find(
      (node) => text(node) === label,
    );
    if (!button) {
      fail(`Missing page button ${label}`);
      return document.createElement('button');
    }
    return button;
  }

  async function press(button: HTMLElement): Promise<void> {
    button.focus();
    button.click();
    await settle();
  }

  async function filterWater(): Promise<void> {
    setValue(find<HTMLSelectElement>(root(), '#type-filter'), 'water');
    await settle();
    expect(firstCard()).toBe(WATER_IDS[0]);
  }

  async function settle(): Promise<void> {
    for (let round = 0; round < 40; round++) {
      await tick(fixture);
      const pending = http.match(() => true).filter((req) => !req.cancelled);
      if (pending.length === 0) {
        await tick(fixture);
        return;
      }
      pending.forEach(respond);
    }
    throw new Error('HTTP traffic did not settle');
  }

  function respond(req: TestRequest): void {
    const url = req.request.urlWithParams;
    const detail = url.match(/\/pokemon\/(\d+)\/?$/);
    if (url.startsWith(`${POKEAPI}/pokemon?`)) {
      req.flush({ count: 1351, next: null, previous: null, results: [] });
    } else if (url.startsWith(`${POKEAPI}/type/water`)) {
      req.flush({
        name: 'water',
        pokemon: WATER_IDS.map((id) => ({
          slot: 1,
          pokemon: { name: `species-${id}`, url: `${POKEAPI}/pokemon/${id}/` },
        })),
      });
    } else if (detail && !failDetails) {
      req.flush(makePokemon(Number(detail[1])));
    } else {
      req.flush({}, { status: 404, statusText: 'Not Found' });
    }
  }
});

function makePokemon(id: number): Pokemon {
  const sprite = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
  return {
    id,
    name: `species-${id}`,
    height: 4,
    weight: 60,
    sprites: { front_default: sprite, front_shiny: sprite },
    types: [{ type: { name: 'water' } }],
    abilities: [{ ability: { name: 'torrent' }, is_hidden: false }],
    stats: [{ base_stat: 40, stat: { name: 'hp' } }],
  } as Pokemon;
}
