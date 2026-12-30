import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest
} from '@angular/common/http/testing';
import { Component, provideZoneChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Pokemon } from '../../models/pokemon.model';
import { PokemonComponent } from './pokemon.component';

@Component({ standalone: true, template: 'detalle' })
class PokemonDetailRouteStub {}

const POKEAPI = 'https://pokeapi.co/api/v2';
const POKEAPI_COUNT = 1351;
const NATIONAL_LAST_ID = 1025;
const GEN9_START = 899;
const GEN9_SPECIES = NATIONAL_LAST_ID - GEN9_START + 1;
const GEN9_PAGES = Math.ceil(GEN9_SPECIES / 20);
const POKEMON_PER_PAGE = 20;

const GENERATION_BOUNDS: ReadonlyArray<{ number: number; start: number; end: number }> = [
  { number: 1, start: 1, end: 151 },
  { number: 2, start: 152, end: 251 },
  { number: 3, start: 252, end: 386 },
  { number: 4, start: 387, end: 493 },
  { number: 5, start: 494, end: 649 },
  { number: 6, start: 650, end: 721 },
  { number: 7, start: 722, end: 809 },
  { number: 8, start: 810, end: 898 },
  { number: 9, start: GEN9_START, end: NATIONAL_LAST_ID }
];

function expectedGenerationPageCount(genNumber: number): number {
  const gen = GENERATION_BOUNDS.find((entry) => entry.number === genNumber);
  expect(gen).withContext(`generation ${genNumber} bounds`).toBeTruthy();
  const speciesInGen = gen!.end - gen!.start + 1;
  return Math.ceil(speciesInGen / POKEMON_PER_PAGE);
}

interface CatalogEntry {
  name: string;
  url: string;
}

describe('PokemonComponent catalog bounds and suggestion ids', () => {
  let fixture: ComponentFixture<PokemonComponent>;
  let httpMock: HttpTestingController;
  let failPokemonIds: boolean;
  let router: Router;

  beforeEach(async () => {
    localStorage.clear();
    failPokemonIds = false;
    spyOn(window, 'setInterval').and.returnValue(0 as unknown as number);

    await TestBed.configureTestingModule({
      imports: [PokemonComponent],
      providers: [
        provideZoneChangeDetection({ eventCoalescing: true }),
        provideHttpClient(),
        provideHttpClientTesting(),
        // Cards will become links; current list tests must keep compiling.
        provideRouter([
          { path: 'pokemon', component: PokemonComponent },
          { path: 'pokemon/:id', component: PokemonDetailRouteStub }
        ])
      ]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(PokemonComponent);
  });

  afterEach(() => {
    drainOutstandingRequests();
    httpMock.verify();
    fixture.destroy();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('S3a: Gen 9 shows exactly 7 numeric page buttons and max label 7', async () => {
    await renderLoadedList();
    await openGeneration('Gen 9');

    const pageNumbers = visiblePageNumbers();
    expect(pageNumbers.length).toBe(7);
    expect(Math.max(...pageNumbers)).toBe(7);
  });

  it('S3b: Gen 5 shows exactly 8 numeric page buttons and page 1 includes Snivy', async () => {
    await renderLoadedList();
    await openGeneration('Gen 5');

    expect(visiblePageNumbers().length).toBe(8);
    expect(cardNames()).toContain(displayName('snivy'));
  });

  it('S3c: generations 1-9 expose one numeric button per page, at most 10, Gen 9 never shows 23', async () => {
    await renderLoadedList();

    for (let genNumber = 1; genNumber <= 9; genNumber++) {
      await openGeneration(`Gen ${genNumber}`);
      const pageNumbers = visiblePageNumbers();
      const expectedPages = expectedGenerationPageCount(genNumber);

      expect(pageNumbers.length)
        .withContext(`Gen ${genNumber} button count`)
        .toBe(expectedPages);
      expect(pageNumbers.length)
        .withContext(`Gen ${genNumber} cap`)
        .toBeLessThanOrEqual(10);

      if (genNumber === 9) {
        expect(pageNumbers).not.toContain(23);
        expect(buttonLabels()).not.toContain('23');
      }
    }
  });

  it('S3d: on page 1 Anterior is disabled and Siguiente enabled; on the last page Siguiente is disabled', async () => {
    await renderLoadedList();
    await openGeneration('Gen 5');

    const anteriorOnFirst = findButton('Anterior');
    const siguienteOnFirst = findButton('Siguiente');
    expect(anteriorOnFirst).withContext('Anterior on page 1').toBeTruthy();
    expect(siguienteOnFirst).withContext('Siguiente on page 1').toBeTruthy();
    expect(anteriorOnFirst!.disabled).toBeTrue();
    expect(siguienteOnFirst!.disabled).toBeFalse();

    await openLastVisiblePage();

    const anteriorOnLast = findButton('Anterior');
    const siguienteOnLast = findButton('Siguiente');
    expect(anteriorOnLast!.disabled).toBeFalse();
    expect(siguienteOnLast!.disabled).toBeTrue();
  });

  /**
   * S3e (browser only, not Karma): at viewport 390×844 on /home,
   * documentElement.scrollWidth must be <= clientWidth.
   * RED evidence from parent: published /home measured scrollWidth 395 vs clientWidth 390.
   */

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

  it('S5a: the list card for species-1 opens /pokemon/1', async () => {
    await renderLoadedList();

    const target = navigationTargetForCard(displayName(speciesName(1)));
    expect(target)
      .withContext('species-1 card needs a link or control targeting /pokemon/1')
      .toBe('/pokemon/1');
  });

  it('S5b: the venusaur-mega search result opens /pokemon/10033', async () => {
    await renderLoadedList();
    await typeSearch('venusaur-mega');
    chooseSuggestion('venusaur-mega');
    await settleHttp();

    expect(cardNames()).toContain(displayName('venusaur-mega'));
    const target = navigationTargetForCard(displayName('venusaur-mega'));
    expect(target)
      .withContext('search result card needs a link or control targeting /pokemon/10033')
      .toBe('/pokemon/10033');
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

  function navigationTargetForCard(display: string): string | null {
    const heading = (
      Array.from(fixture.nativeElement.querySelectorAll('h3')) as HTMLElement[]
    ).find((node) => (node.textContent || '').trim() === display);
    if (!heading) {
      return null;
    }

    const link =
      heading.closest('a') ||
      heading.parentElement?.closest('a') ||
      heading.parentElement?.parentElement?.querySelector('a');
    if (link) {
      return normalizeAppPath(link.getAttribute('href') || '');
    }

    const control =
      heading.closest('button') ||
      heading.closest('[role="link"]') ||
      heading.closest('[role="button"]');
    if (control) {
      (control as HTMLElement).click();
      fixture.detectChanges();
      return normalizeAppPath(router.url);
    }

    heading.click();
    fixture.detectChanges();
    const afterClick = normalizeAppPath(router.url);
    return afterClick.startsWith('/pokemon/') ? afterClick : null;
  }
});

function normalizeAppPath(raw: string): string {
  if (!raw) {
    return '';
  }
  try {
    const url = new URL(raw, 'http://localhost');
    return url.pathname;
  } catch {
    return raw.split('?')[0].split('#')[0];
  }
}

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
  if (id === 495) {
    return 'snivy';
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
