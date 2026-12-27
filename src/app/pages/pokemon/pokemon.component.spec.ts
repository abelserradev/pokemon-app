import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest
} from '@angular/common/http/testing';
import { provideZoneChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Pokemon } from '../../models/pokemon.model';
import { PokemonComponent } from './pokemon.component';

const POKEAPI = 'https://pokeapi.co/api/v2';
const POKEAPI_COUNT = 1351;
const NATIONAL_LAST_ID = 1025;
const GEN9_START = 899;
const GEN9_SPECIES = NATIONAL_LAST_ID - GEN9_START + 1;
const GEN9_PAGES = Math.ceil(GEN9_SPECIES / 20);

interface CatalogEntry {
  name: string;
  url: string;
}

describe('PokemonComponent catalog bounds and suggestion ids', () => {
  let fixture: ComponentFixture<PokemonComponent>;
  let httpMock: HttpTestingController;
  let failPokemonIds: boolean;

  beforeEach(async () => {
    localStorage.clear();
    failPokemonIds = false;
    spyOn(window, 'setInterval').and.returnValue(0 as unknown as number);

    await TestBed.configureTestingModule({
      imports: [PokemonComponent],
      providers: [
        provideZoneChangeDetection({ eventCoalescing: true }),
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PokemonComponent);
  });

  afterEach(() => {
    drainOutstandingRequests();
    httpMock.verify();
    fixture.destroy();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('S1a: with /pokemon count 1351, Gen 9 pagination stops at the national last page, not page 23', async () => {
    await renderLoadedList();
    await openGeneration('Gen 9');

    const pageNumbers = visiblePageNumbers();
    expect(pageNumbers.length).toBeGreaterThan(0);
    expect(Math.max(...pageNumbers)).toBe(GEN9_PAGES);
    expect(pageNumbers).not.toContain(23);
    expect(buttonLabels()).not.toContain('23');
  });

  it('S1b: the last Gen 9 page shows national species cards 1019-1025, not an empty grid', async () => {
    await renderLoadedList();
    await openGeneration('Gen 9');
    await openLastVisiblePage();

    const pageText = visibleText();
    for (let id = 1019; id <= NATIONAL_LAST_ID; id++) {
      expect(pageText).toContain(displayName(speciesName(id)));
    }
  });

  it('S1c: when a page returns no pokemon, the user sees an error instead of a blank page', async () => {
    failPokemonIds = true;
    fixture.detectChanges();
    await settleHttp();

    expect(cardNames().length).toBe(0);
    expect(visibleErrorMessage().length).toBeGreaterThan(0);
  });

  it('B2-retry-ok: after an empty page, Volver a la lista reloads the current page and cards appear', async () => {
    failPokemonIds = true;
    fixture.detectChanges();
    await settleHttp();

    expect(cardNames().length).toBe(0);
    expect(visibleErrorMessage().length).toBeGreaterThan(0);

    failPokemonIds = false;
    const retry = findButton('Volver a la lista');
    expect(retry).withContext('retry control with exact text Volver a la lista').toBeTruthy();
    expect(findButton('← Volver a la lista')).toBeUndefined();
    retry!.click();
    fixture.detectChanges();
    await settleHttp();

    expect(cardNames().length).toBeGreaterThan(0);
    expect(visibleText()).toContain(displayName(speciesName(1)));
    expect(visibleText()).not.toContain('No hay Pokémon para mostrar en esta página.');
  });

  it('B2-retry-fail: if the retry reload fails again, the error stays visible and the grid is not silently empty', async () => {
    failPokemonIds = true;
    fixture.detectChanges();
    await settleHttp();

    expect(cardNames().length).toBe(0);
    expect(visibleErrorMessage().length).toBeGreaterThan(0);

    const retry = findButton('Volver a la lista');
    expect(retry).withContext('retry control with exact text Volver a la lista').toBeTruthy();
    retry!.click();
    fixture.detectChanges();
    await settleHttp();

    const errorText = visibleErrorMessage();
    const cards = cardNames();
    expect(errorText.length).withContext('reload failure must keep a visible error').toBeGreaterThan(0);
    expect(cards.length === 0 && errorText.length === 0)
      .withContext('must not leave 0 cards and no message')
      .toBeFalse();
  });

  it('S2a: a form whose catalog URL ends in 10033 is suggested as #10033', async () => {
    await renderLoadedList();
    await typeSearch('venusaur-mega');

    const suggestion = suggestionTextMatching('venusaur-mega');
    expect(suggestion).toContain('#10033');
  });

  it('S2b: choosing the venusaur-mega suggestion still searches by name and shows the result', async () => {
    await renderLoadedList();
    await typeSearch('venusaur-mega');
    chooseSuggestion('venusaur-mega');
    await settleHttp();

    const resultText = visibleText();
    expect(cardNames()).toContain(displayName('venusaur-mega'));
    expect(resultText).toContain(displayName('venusaur-mega'));
    expect(resultText).not.toContain(displayName('species-1'));
  });

  it('S2c: national species pikachu keeps showing its real id #25', async () => {
    await renderLoadedList();
    await typeSearch('pikachu');

    const suggestion = suggestionTextMatching('pikachu');
    expect(suggestion).toContain('#25');
  });

  async function renderLoadedList(): Promise<void> {
    fixture.detectChanges();
    await settleHttp();
  }

  async function openGeneration(label: string): Promise<void> {
    const genButton = findButton(label);
    expect(genButton).withContext(`generation control ${label}`).toBeTruthy();
    genButton!.click();
    fixture.detectChanges();
    await settleHttp();
  }

  async function openLastVisiblePage(): Promise<void> {
    const pages = visiblePageNumbers();
    expect(pages.length).withContext('Gen 9 should expose page buttons').toBeGreaterThan(0);
    const lastPage = Math.max(...pages);
    const pageButton = findButton(String(lastPage));
    expect(pageButton).withContext(`last page button ${lastPage}`).toBeTruthy();
    pageButton!.click();
    fixture.detectChanges();
    await settleHttp();
  }

  async function typeSearch(query: string): Promise<void> {
    const input = fixture.nativeElement.querySelector(
      'input[placeholder="Buscar Pokémon por nombre..."]'
    ) as HTMLInputElement | null;
    expect(input).withContext('search field').toBeTruthy();
    input!.value = query;
    input!.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function chooseSuggestion(name: string): void {
    const item = suggestionElement(name);
    expect(item).withContext(`suggestion ${name}`).toBeTruthy();
    item!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    fixture.detectChanges();
  }

  async function settleHttp(): Promise<void> {
    for (let round = 0; round < 60; round++) {
      fixture.detectChanges();
      const pending = httpMock.match(() => true);
      if (pending.length === 0) {
        await Promise.resolve();
        await fixture.whenStable();
        fixture.detectChanges();
        const later = httpMock.match(() => true);
        if (later.length === 0) {
          return;
        }
        later.forEach((req) => respond(req));
        await Promise.resolve();
        await fixture.whenStable();
        continue;
      }

      pending.forEach((req) => respond(req));
      await Promise.resolve();
      await fixture.whenStable();
    }

    throw new Error('HTTP traffic did not settle');
  }

  function respond(req: TestRequest): void {
    const url = req.request.url;

    if (req.request.method === 'POST' && url.includes('/search/track')) {
      req.flush('ignored', { status: 500, statusText: 'track skipped' });
      return;
    }

    if (req.request.method === 'GET' && url.includes('/favorites/')) {
      req.flush([]);
      return;
    }

    if (isProbeUrl(url)) {
      req.flush({
        count: POKEAPI_COUNT,
        next: null,
        previous: null,
        results: [{ name: 'bulbasaur', url: `${POKEAPI}/pokemon/1/` }]
      });
      return;
    }

    if (isCatalogUrl(url)) {
      req.flush({
        count: POKEAPI_COUNT,
        next: null,
        previous: null,
        results: catalogResults()
      });
      return;
    }

    const named = url.match(/\/pokemon\/([a-z0-9-]+)\/?$/i);
    if (named && !/^\d+$/.test(named[1])) {
      const formName = named[1].toLowerCase();
      const formId = formName === 'venusaur-mega' ? 10033 : formName === 'pikachu' ? 25 : 1;
      req.flush(makePokemon(formId, formName));
      return;
    }

    const idMatch = url.match(/\/pokemon\/(\d+)\/?$/);
    if (idMatch) {
      const id = Number(idMatch[1]);
      if (failPokemonIds || id < 1 || id > NATIONAL_LAST_ID) {
        req.flush('missing', { status: 404, statusText: 'Not Found' });
        return;
      }
      req.flush(makePokemon(id, speciesName(id)));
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
      req.flush({});
    });
  }

  function catalogResults(): CatalogEntry[] {
    const results: CatalogEntry[] = [];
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

  function visiblePageNumbers(): number[] {
    return buttonLabels()
      .filter((label) => /^\d+$/.test(label))
      .map((label) => Number(label));
  }

  function buttonLabels(): string[] {
    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button')
    ) as HTMLButtonElement[];
    return buttons.map((button) => (button.textContent || '').trim());
  }

  function findButton(label: string): HTMLButtonElement | undefined {
    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button')
    ) as HTMLButtonElement[];
    return buttons.find((button) => (button.textContent || '').trim() === label);
  }

  function cardNames(): string[] {
    const headings = Array.from(fixture.nativeElement.querySelectorAll('h3')) as HTMLElement[];
    return headings.map((heading) => (heading.textContent || '').trim());
  }

  function visibleText(): string {
    return (fixture.nativeElement.textContent || '').replace(/\s+/g, ' ');
  }

  function visibleErrorMessage(): string {
    const retry = findButton('Volver a la lista');
    if (!retry) {
      return '';
    }
    const block = retry.parentElement;
    return (block?.textContent || '').replace('Volver a la lista', '').trim();
  }

  function suggestionElement(name: string): HTMLElement | undefined {
    const needle = name.toLowerCase();
    const nodes = Array.from(fixture.nativeElement.querySelectorAll('div')) as HTMLElement[];
    const matches = nodes.filter((node) => {
      const text = (node.textContent || '').toLowerCase().replace(/\s+/g, ' ').trim();
      const nestedDivs = node.querySelectorAll('div').length;
      return nestedDivs === 0 && text.includes(needle) && /#\d+/.test(text);
    });
    return matches.sort(
      (left, right) => (left.textContent || '').length - (right.textContent || '').length
    )[0];
  }

  function suggestionTextMatching(name: string): string {
    const item = suggestionElement(name);
    expect(item).withContext(`visible suggestion for ${name}`).toBeTruthy();
    return (item!.textContent || '').replace(/\s+/g, ' ');
  }
});

function isProbeUrl(url: string): boolean {
  return /\/pokemon\?limit=1$/.test(url);
}

function isCatalogUrl(url: string): boolean {
  return /\/pokemon\?limit=\d+$/.test(url) && !isProbeUrl(url);
}

function speciesName(id: number): string {
  if (id === 25) {
    return 'pikachu';
  }
  return `species-${id}`;
}

function displayName(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function makePokemon(id: number, name: string): Pokemon {
  return {
    id,
    name,
    height: 1,
    weight: 1,
    sprites: {
      front_default: `${name}.png`,
      front_shiny: `${name}-shiny.png`,
      other: { 'official-artwork': { front_default: `${name}-art.png` } }
    },
    types: [{ type: { name: 'normal' } }],
    abilities: [{ ability: { name: 'overgrow' }, is_hidden: false }],
    stats: [{ base_stat: 45, stat: { name: 'hp' } }]
  };
}
