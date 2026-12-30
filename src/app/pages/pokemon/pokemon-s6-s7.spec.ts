import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { Component, provideZoneChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Pokemon, PokemonSuggestion } from '../../models/pokemon.model';
import { PokemonCacheService } from '../../services/pokemon-cache.service';
import { PokemonComponent } from './pokemon.component';

@Component({ standalone: true, template: 'detalle' })
class DetailStub {}

const POKEAPI = 'https://pokeapi.co/api/v2';
const NOT_FOUND = 'No se encontró el Pokémon. Intenta con otro nombre.';
const FILTER_ERROR = 'No se pudo cargar el filtro por tipo.';
const EMPTY_PAGE_ERROR = 'No hay Pokémon para mostrar en esta página.';

const TYPE_LABELS: Record<string, string> = {
  normal: 'Normal',
  fighting: 'Lucha',
  flying: 'Volador',
  poison: 'Veneno',
  ground: 'Tierra',
  rock: 'Roca',
  bug: 'Bicho',
  ghost: 'Fantasma',
  steel: 'Acero',
  fire: 'Fuego',
  water: 'Agua',
  grass: 'Planta',
  electric: 'Eléctrico',
  psychic: 'Psíquico',
  ice: 'Hielo',
  dragon: 'Dragón',
  dark: 'Siniestro',
  fairy: 'Hada',
};

// Ids above 20 stay out of the per-id cache filled by the first unfiltered page.
const WATER_GEN1 = range(40, 71);
const WATER_GEN2 = [152, ...range(160, 180), 251];
const FIRE_GEN1 = range(100, 119);
const ELECTRIC_GEN1 = [125, 135];

const CATALOG: PokemonSuggestion[] = [
  // Higher ids first so numeric suggestions have to be sorted.
  { id: 259, name: 'marshtomp' },
  { id: 252, name: 'treecko' },
  { id: 4, name: 'charmander' },
  { id: 25, name: 'pikachu' },
  { id: 26, name: 'raichu' },
  { id: 83, name: 'farfetchd' },
  { id: 122, name: 'mr-mime' },
  { id: 149, name: 'dragonite' },
  { id: 29, name: 'nidoran-f' },
  { id: 32, name: 'nidoran-m' },
  { id: 250, name: 'ho-oh' },
  { id: 10001, name: 'deoxys-attack' },
  { id: 386, name: 'deoxys-normal' },
  { id: 669, name: 'flabebe' },
  { id: 701, name: 'hawlucha' },
  { id: 772, name: 'type-null' },
  { id: 785, name: 'tapu-koko' },
  { id: 10033, name: 'venusaur-mega' },
];

describe('PokemonComponent S6 stats toggle, S7 type filter and search', () => {
  let fixture: ComponentFixture<PokemonComponent> | undefined;
  let httpMock: HttpTestingController;
  let noMotion: HTMLStyleElement;
  let requested: string[];
  let typeIds: Record<string, number[]>;
  let typeOverride: Record<string, 'error' | object>;
  let heldTypes: Set<string>;
  let heldRequests: TestRequest[];
  let failDetails: boolean;
  let failedIds: Set<number>;
  let touchDevice: boolean;

  beforeEach(async () => {
    localStorage.clear();
    spyOn(window, 'setInterval').and.returnValue(0 as unknown as number);
    touchDevice = false;
    spyOn(window, 'matchMedia').and.callFake((media: string) =>
      fakeMediaQuery(media, touchDevice && /hover|pointer/.test(media)),
    );

    fixture = undefined;
    requested = [];
    typeIds = {
      water: [10034, ...[...WATER_GEN1].reverse(), 40, ...WATER_GEN2, 10009],
      fire: FIRE_GEN1,
      electric: ELECTRIC_GEN1,
      dark: [197, 198, 10048],
      fighting: [106, 107],
      bug: [123, 127],
    };
    typeOverride = {};
    heldTypes = new Set();
    heldRequests = [];
    failDetails = false;
    failedIds = new Set();

    noMotion = document.createElement('style');
    noMotion.textContent =
      '*, *::before, *::after { transition: none !important; animation: none !important; }';
    document.head.appendChild(noMotion);

    await TestBed.configureTestingModule({
      imports: [PokemonComponent],
      providers: [
        provideZoneChangeDetection({ eventCoalescing: true }),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'pokemon', component: PokemonComponent },
          { path: 'pokemon/:id', component: DetailStub },
        ]),
      ],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    [...heldRequests, ...httpMock.match(() => true)]
      .filter((req) => !req.cancelled)
      .forEach((req) => req.flush({}, { status: 500, statusText: 'drained' }));
    fixture?.destroy();
    noMotion.remove();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  describe('S6 stats toggle', () => {
    it('S6.1: on a touch device the toggle starts pressed and stats are visible', async () => {
      touchDevice = true;
      await mount();

      expect(text(toggle())).toBe('Mostrar estadísticas');
      expect(toggle().getAttribute('type')).toBe('button');
      expectStatsState(true);
    });

    it('S6.1: on a hover-capable device the toggle starts off', async () => {
      await mount();

      expectStatsState(false);
    });

    it('S6.1: without window.matchMedia the toggle starts off', async () => {
      const original = Object.getOwnPropertyDescriptor(window, 'matchMedia');
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: undefined,
      });
      try {
        await mount();
        expectStatsState(false);
      } finally {
        if (original) {
          Object.defineProperty(window, 'matchMedia', original);
        }
      }
    });

    it('S6.2: visible stats sit in normal flow below the card info without hover', async () => {
      touchDevice = true;
      await mount();
      expectStatsState(true);

      const cards = all('a.pokemon-card');
      expect(cards.length).toBe(20);
      for (const card of cards) {
        const stats = card.querySelector('.pokemon-stats') as HTMLElement;
        const info = card.querySelector('.pokemon-info') as HTMLElement;
        const style = getComputedStyle(stats);
        const href = card.getAttribute('href') ?? '';

        expect(style.opacity).withContext(`${href} opacity`).toBe('1');
        expect(style.position).withContext(`${href} position`).toBe('static');
        expect(style.display).withContext(`${href} display`).not.toBe('none');
        expect(style.visibility).toBe('visible');
        // Half a pixel absorbs subpixel rounding.
        expect(stats.getBoundingClientRect().top)
          .withContext(`${href} stats below info`)
          .toBeGreaterThanOrEqual(info.getBoundingClientRect().bottom - 0.5);
      }
    });

    it('S6.3: pressing the toggle flips the state without navigating or requesting', async () => {
      await mount();
      const router = TestBed.inject(Router);
      const urlBefore = router.url;
      requested = [];

      await click(toggle());
      expectStatsState(true);

      await click(toggle());
      expectStatsState(false);

      expect(router.url).toBe(urlBefore);
      expect(requested).toEqual([]);
    });

    it('S6.4: stats turned on stay on across pages, generations and search results', async () => {
      await mount();
      await click(toggle());

      await openPage(2);
      expectStatsState(true);

      await openGeneration(2);
      expectStatsState(true);

      await search('pikachu');
      expectStatsState(true);
      const stats = find('a.pokemon-card.featured .pokemon-stats');
      expect(getComputedStyle(stats).opacity).toBe('1');
      expect(getComputedStyle(stats).position).toBe('static');
    });

    it('S6.4: stats turned off on a touch device stay off after changing page', async () => {
      touchDevice = true;
      await mount();
      expectStatsState(true);
      await click(toggle());

      await openPage(2);
      await openGeneration(3);

      expectStatsState(false);
    });

    it('S6.5: with the toggle off stats stay hidden until hover or focus', async () => {
      touchDevice = true;
      await mount();
      expectStatsState(true);
      await click(toggle());
      expectStatsState(false);

      const stats = find('a.pokemon-card .pokemon-stats');
      expect(getComputedStyle(stats).opacity).toBe('0');

      for (const state of [':hover', ':focus-visible', ':focus-within']) {
        const opacity = withForcedState(
          state,
          () => getComputedStyle(stats).opacity,
        );
        expect(opacity).withContext(`stats on ${state}`).toBe('1');
      }
    });

    it('S6.6: with stats visible each card remains a single link without nested controls', async () => {
      touchDevice = true;
      await mount();
      expectStatsState(true);

      expect(cardIds()).toEqual(range(1, 20));
      const nested = all('a.pokemon-card').flatMap((card) =>
        Array.from(
          card.querySelectorAll(
            'a, button, input, select, textarea, [tabindex], [role="button"]',
          ),
        ),
      );
      expect(nested.length).toBe(0);
    });

    it('S6.7: visible stat names and values reach 4.5:1 on a solid background', async () => {
      touchDevice = true;
      await mount();
      expectStatsState(true);

      const card = find('a.pokemon-card');
      for (const selector of ['.stat-name', '.stat-value']) {
        const node = card.querySelector(selector) as HTMLElement;
        const background = effectiveBackground(node);
        expect(alpha(background))
          .withContext(`${selector} solid background`)
          .toBe(1);
        expect(contrast(getComputedStyle(node).color, background))
          .withContext(`${selector} contrast`)
          .toBeGreaterThanOrEqual(4.5);
      }
    });
  });

  describe('S7 type filter', () => {
    it('S7.1: the filter lists Todos los tipos and the 18 types in Spanish order', async () => {
      await mount();

      expect(text(find('label[for="type-filter"]'))).toBe('Filtrar por tipo');
      const options = Array.from(typeSelect().options).map((option) => ({
        value: option.value,
        label: text(option),
      }));
      const expected = Object.entries(TYPE_LABELS)
        .map(([value, label]) => ({ value, label }))
        .sort((a, b) => a.label.localeCompare(b.label, 'es'));

      expect(options).toEqual([
        { value: '', label: 'Todos los tipos' },
        ...expected,
      ]);
      expect(typeSelect().value).toBe('');
      expect(typeRequests()).toEqual([]);
      expect(byTestId('filter-clear')).toBeNull();
    });

    it('S7.2: filtering shows the first 20 sorted ids of the generation and loads only those', async () => {
      await mount();
      requested = [];

      await chooseType('water');

      expect(cardIds()).toEqual(WATER_GEN1.slice(0, 20));
      expect(pageNumbers()).toEqual([1, 2]);
      const summary = find('p[data-testid="filter-summary"]');
      expect(summary.getAttribute('role')).toBe('status');
      expect(text(summary)).toBe('32 Pokémon de tipo Agua en Gen 1');
      expect(detailRequests().sort()).toEqual(
        WATER_GEN1.slice(0, 20).map(String).sort(),
      );
    });

    it('S7.3: the second filtered page shows the rest without refetching the type', async () => {
      await mount();
      await chooseType('water');

      await openPage(2);

      expect(cardIds()).toEqual(WATER_GEN1.slice(20));
      expect(typeRequests()).toEqual(['water']);
      const cached = TestBed.inject(PokemonCacheService).getPokemon(1, 2);
      expect(cached)
        .withContext('filtered page kept out of page cache')
        .toBeNull();
    });

    it('S7.4: changing type returns to page 1 and hides pagination for 20 results', async () => {
      await mount();
      await chooseType('water');
      await openPage(2);

      await chooseType('fire');

      expect(cardIds()).toEqual(FIRE_GEN1);
      expect(root().querySelector('.pagination')).toBeNull();
    });

    it('S7.5: changing generation keeps the type and applies the new bounds from page 1', async () => {
      await mount();
      await chooseType('water');
      await openPage(2);

      await openGeneration(2);

      expect(typeSelect().value).toBe('water');
      expect(cardIds()).toEqual(WATER_GEN2.slice(0, 20));
      expect(text(byTestId('filter-summary'))).toBe(
        `${WATER_GEN2.length} Pokémon de tipo Agua en Gen 2`,
      );
      await openPage(2);
      expect(cardIds()).toEqual(WATER_GEN2.slice(20));
    });

    it('S7.6: a type with no matches in the generation shows the empty state', async () => {
      await mount();

      await chooseType('dark');

      const empty = find('div[data-testid="filter-empty"]');
      expect(empty.getAttribute('role')).toBe('status');
      expect(text(empty)).toBe('No hay Pokémon de tipo Siniestro en Gen 1.');
      expect(cardIds()).toEqual([]);
      expect(root().querySelector('.error')).toBeNull();
      expect(root().querySelector('.pagination')).toBeNull();
      expect(text(clearFilterButton())).toBe('Quitar filtro');
    });

    const failures: Array<[string, 'error' | object]> = [
      ['an HTTP error', 'error'],
      ['a response without the pokemon array', { name: 'fire' }],
    ];
    for (const [label, failure] of failures) {
      it(`S7.7: ${label} shows the filter error and retrying refetches the same type`, async () => {
        await mount();
        typeOverride['fire'] = failure;

        await chooseType('fire');

        expect(text(root().querySelector('.error'))).toContain(FILTER_ERROR);
        expect(text(clearFilterButton())).toBe('Quitar filtro');
        expect(root().querySelector('select#type-filter')).not.toBeNull();

        const attempts = typeRequests().length;
        delete typeOverride['fire'];
        await click(button('Volver a la lista'));

        expect(typeRequests().slice(attempts)).toEqual(['fire']);
        expect(root().querySelector('.error')).toBeNull();
        expect(cardIds()).toEqual(FIRE_GEN1);
      });
    }

    it('S7.7: when every detail fails the page error shows and retrying keeps the filter', async () => {
      await mount();
      failDetails = true;

      await chooseType('electric');

      expect(text(root().querySelector('.error'))).toContain(EMPTY_PAGE_ERROR);

      failDetails = false;
      await click(button('Volver a la lista'));

      expect(typeSelect().value).toBe('electric');
      expect(cardIds()).toEqual(ELECTRIC_GEN1);
    });

    it('S7.8: Quitar filtro restores the unfiltered list on page 1', async () => {
      await mount();
      await chooseType('water');
      await openPage(2);

      await click(clearFilterButton());

      expectUnfilteredGen1();
    });

    it('S7.8: choosing Todos los tipos restores the unfiltered list on page 1', async () => {
      await mount();
      await chooseType('water');
      await openPage(2);
      expect(cardIds()).toEqual(WATER_GEN1.slice(20));

      await chooseType('');

      expectUnfilteredGen1();
    });

    it('S7.8: clearing the filter keeps the generation chosen while filtering', async () => {
      await mount();
      await chooseType('water');
      await openGeneration(2);
      expect(cardIds()).toEqual(WATER_GEN2.slice(0, 20));

      await click(clearFilterButton());

      expect(cardIds()).toEqual(range(152, 171));
      expect(pageNumbers()).toEqual(range(1, 5));
    });

    it('S7.9: a late response for a previous type does not replace the current one', async () => {
      await mount();
      heldTypes.add('fire');

      await chooseType('fire');
      expect(heldRequests.length).withContext('pending /type/fire').toBe(1);
      await chooseType('water');

      heldTypes.clear();
      heldRequests.splice(0).forEach((req) => {
        if (!req.cancelled) {
          req.flush(typePayload('fire'));
        }
      });
      await settle();

      expect(typeSelect().value).toBe('water');
      expect(cardIds()).toEqual(WATER_GEN1.slice(0, 20));
      expect(text(byTestId('filter-summary'))).toBe(
        '32 Pokémon de tipo Agua en Gen 1',
      );
    });

    it('S7.10: recreating the page in the same session restores type and filtered page', async () => {
      await mount();
      await chooseType('water');
      await openPage(2);

      fixture!.destroy();
      await mount();

      expect(typeSelect().value).toBe('water');
      expect(cardIds()).toEqual(WATER_GEN1.slice(20));
      expect(pageNumbers()).toEqual([1, 2]);
    });

    it('S7.10: the active filter is not persisted in localStorage', async () => {
      await mount();
      await chooseType('electric');
      expect(cardIds()).toEqual(ELECTRIC_GEN1);

      const stored = Object.keys(localStorage).map(
        (key) => `${key}=${localStorage.getItem(key)}`,
      );
      expect(stored.filter((entry) => entry.includes('electric'))).toEqual([]);
    });

    it('S7.11: search ignores the filter and leaving the result returns to the filtered list', async () => {
      await mount();
      await chooseType('fire');

      await search('pikachu');
      expect(featuredId()).toBe(25);
      await click(find('.back-button'));
      expect(cardIds()).toEqual(FIRE_GEN1);

      await search('386');
      expect(featuredId()).toBe(386);
      await click(find('.back-button'));
      expect(cardIds()).toEqual(FIRE_GEN1);
      expect(typeSelect().value).toBe('fire');
    });

    it('S7.11: choosing a type from a search result leaves search mode and filters', async () => {
      await mount();
      await search('pikachu');

      await chooseType('fire');

      expect(root().querySelector('a.pokemon-card.featured')).toBeNull();
      expect(cardIds()).toEqual(FIRE_GEN1);
    });

    it('S7.10: restoring a filter outside Gen 1 keeps its page', async () => {
      await mount();
      await openGeneration(2);
      await chooseType('water');
      await openPage(2);

      fixture!.destroy();
      await mount();

      expect(cardIds()).toEqual(WATER_GEN2.slice(20));
    });

    it('S7.9: clearing a filter whose request is pending restores the cached list', async () => {
      await mount();
      heldTypes.add('fire');
      await chooseType('fire');

      await click(clearFilterButton());
      heldRequests
        .splice(0)
        .forEach((req) => !req.cancelled && req.flush(typePayload('fire')));
      await settle();

      expectUnfilteredGen1();
      expect(root().querySelector('.pokemon-loading')).toBeNull();
    });

    it('S7.11: leaving a search that interrupted a filter load shows the filtered list', async () => {
      await mount();
      heldTypes.add('fire');
      await chooseType('fire');
      await search('pikachu');
      expect(featuredId()).toBe(25);

      heldTypes.clear();
      heldRequests
        .splice(0)
        .forEach((req) => !req.cancelled && req.flush(typePayload('fire')));
      await click(find('.back-button'));

      expect(cardIds()).toEqual(FIRE_GEN1);
    });

    it('S7.7: submitting an empty search after a filter error does not leave a blank list', async () => {
      await mount();
      typeOverride['fire'] = 'error';
      await chooseType('fire');

      await click(find('.search-button'));

      expect(text(root().querySelector('.error'))).toContain(FILTER_ERROR);
    });
  });

  describe('S7 extended search', () => {
    it('S7.12: the search field explains the accepted inputs and labels its controls', async () => {
      await mount();

      const hint = find('p#search-hint[data-testid="search-hint"]');
      expect(text(hint)).toBe(
        'Busca por nombre, número (ej. 25) o tipo (ej. fuego).',
      );
      expect(searchInput().getAttribute('aria-label')).toBe('Buscar Pokémon');
      expect(searchInput().getAttribute('aria-describedby')).toBe(
        'search-hint',
      );
      expect(find('.search-button').getAttribute('aria-label')).toBe('Buscar');

      await typeSearch('pika');
      expect(find('.clear-button').getAttribute('aria-label')).toBe(
        'Limpiar búsqueda',
      );
    });

    it('S7.12: numeric queries with or without # and leading zeros show #25', async () => {
      await mount();

      for (const query of ['25', '#25', '025', '# 25']) {
        await search(query);

        expect(featuredId()).withContext(query).toBe(25);
        expect(text(root().querySelector('.pokemon-number'))).toBe('#25');
        await click(find('.clear-button'));
      }
    });

    it('S7.12: a single digit submitted with the search button finds that pokemon', async () => {
      await mount();
      await typeSearch('4');

      await click(find('.search-button'));

      expect(featuredId()).toBe(4);
    });

    it('S7.12: form ids from 10001 can be searched by number', async () => {
      await mount();

      await search('#10033');

      expect(featuredId()).toBe(10033);
    });

    for (const query of ['5000', '0', '1026']) {
      it(`S7.13: out-of-range id ${query} shows not found without any request`, async () => {
        await mount();
        requested = [];

        await search(query);

        expect(text(root().querySelector('.error'))).toContain(NOT_FOUND);
        expect(requested).toEqual([]);
      });
    }

    const typeQueries: Array<[string, string]> = [
      ['fuego', 'fire'],
      ['FUEGO', 'fire'],
      ['tipo fuego', 'fire'],
      ['fire', 'fire'],
      ['electrico', 'electric'],
      ['Eléctrico', 'electric'],
      ['pelea', 'fighting'],
      ['insecto', 'bug'],
    ];
    for (const [query, slug] of typeQueries) {
      it(`S7.14: searching "${query}" applies the ${slug} filter`, async () => {
        await mount();

        await search(query);

        expect(typeSelect().value).toBe(slug);
        expect(cardIds()).toEqual(typeIds[slug]);
        expect(searchInput().value).toBe('');
      });
    }

    it('S7.14: a type search from a result applies in the current generation', async () => {
      await mount();
      await openGeneration(2);
      await search('pikachu');

      await search('agua');

      expect(root().querySelector('a.pokemon-card.featured')).toBeNull();
      expect(cardIds()).toEqual(WATER_GEN2.slice(0, 20));
    });

    it('S7.15: names that only contain a type name are searched by name', async () => {
      await mount();

      for (const name of ['dragonite', 'hawlucha']) {
        requested = [];
        await search(name);

        expect(detailRequests()).withContext(name).toEqual([name]);
        expect(typeRequests()).withContext(name).toEqual([]);
        expect(featuredId()).withContext(name).toBe(idOf(name));
      }
    });

    const normalized: Array<[string, string]> = [
      ['Mr. Mime', 'mr-mime'],
      ['Flabébé', 'flabebe'],
      ['Farfetch’d', 'farfetchd'],
      ["Farfetch'd", 'farfetchd'],
      ['Type: Null', 'type-null'],
      ['Nidoran♀', 'nidoran-f'],
      ['Nidoran♂', 'nidoran-m'],
      ['  Tapu   Koko ', 'tapu-koko'],
      ['Ho-Oh', 'ho-oh'],
    ];
    it('S7.16: accents, punctuation, gender signs and spacing are normalized to slugs', async () => {
      await mount();

      // Two variants share a slug; without this the second is served from cache.
      spyOn(
        TestBed.inject(PokemonCacheService),
        'getDetailByName',
      ).and.returnValue(null);
      for (const [query, slug] of normalized) {
        requested = [];
        await search(query);

        expect(detailRequests()).withContext(query).toEqual([slug]);
        expect(featuredId()).withContext(query).toBe(idOf(slug));
      }
    });

    it('S7.17: a species prefix resolves to its default form', async () => {
      await mount();
      requested = [];

      await search('deoxys');

      expect(detailRequests()).toEqual(['deoxys-normal']);
      expect(featuredId()).toBe(386);
    });

    it('S7.18: typing a number suggests the exact id first, then ascending prefixes', async () => {
      await mount();

      await typeSearch('25');

      expect(suggestionIds()).toEqual([25, 250, 252, 259]);
    });

    it('S7.18: a single digit already suggests matching ids', async () => {
      await mount();

      await typeSearch('4');

      expect(suggestionIds()[0]).toBe(4);
    });

    it('S7.18: name suggestions ignore punctuation, spacing and hyphens', async () => {
      await mount();

      const cases: Array<[string, number]> = [
        ['mr mime', 122],
        ['Mr. Mime', 122],
        ['mrmime', 122],
        ['Nidoran♂', 32],
      ];
      for (const [query, id] of cases) {
        await typeSearch(query);

        expect(suggestionIds()[0]).withContext(query).toBe(id);
      }
    });

    it('S7.19: an exact name still shows that pokemon', async () => {
      await mount();
      requested = [];

      await search('pikachu');

      expect(detailRequests()).toEqual(['pikachu']);
      expect(featuredId()).toBe(25);
    });

    it('S7.19: choosing a suggestion found by number searches it by name', async () => {
      await mount();
      requested = [];
      await typeSearch('122');

      const first = all('.suggestion-item')[0];
      expect(first).withContext('suggestion for 122').toBeTruthy();
      first?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      await settle();

      expect(detailRequests()).toEqual(['mr-mime']);
      expect(featuredId()).toBe(122);
    });

    it('S7.20: path characters in the query never reach the URL raw', async () => {
      await mount();
      requested = [];

      await search('../x?y=1');

      for (const url of requested) {
        expect(url).toMatch(
          /^https:\/\/pokeapi\.co\/api\/v2\/pokemon\/[a-z0-9-]+\/?$/,
        );
      }
      expect(text(root().querySelector('.error'))).toContain(NOT_FOUND);
    });
  });

  describe('S8 closed generation dropdown', () => {
    it('S8.7: the closed generation dropdown is hidden from focus and visible when open', async () => {
      await mount();

      withMobileMedia(() => {
        expect(getComputedStyle(find('.dropdown-menu')).visibility).toBe(
          'hidden',
        );
      });

      await click(find('.dropdown-toggle'));

      withMobileMedia(() => {
        expect(getComputedStyle(find('.dropdown-menu')).visibility).toBe(
          'visible',
        );
      });
    });
  });

  describe('S7 regressions', () => {
    it('S7.11: retrying after a failed search does not bring back the previous result', async () => {
      await mount();
      await search('pikachu');
      await search('5000');

      await click(button('Volver a la lista'));

      expect(featuredId()).toBeNull();
      expect(cardIds()).toEqual(range(1, 20));
    });

    it('S7.11: choosing a generation leaves the search result', async () => {
      await mount();
      await search('pikachu');

      await openGeneration(2);

      expect(featuredId()).toBeNull();
      expect(cardIds()).toEqual(range(152, 171));
    });

    it('S7.9: the previous list is hidden and cannot be paged while freshness is checked', async () => {
      await mount();
      let release!: (fresh: boolean) => void;
      spyOn(
        TestBed.inject(PokemonCacheService),
        'ensureFreshness',
      ).and.returnValue(new Promise<boolean>((resolve) => (release = resolve)));
      const component = fixture!.componentInstance;

      const loading = component.applyTypeFilter('water');
      fixture!.detectChanges();
      await component.changePage(2);

      expect(cardIds()).toEqual([]);
      expect(component.currentPage).toBe(1);
      release(true);
      await new Promise((resolve) => setTimeout(resolve));
      await settle();
      await loading;
      expect(cardIds()).toEqual(WATER_GEN1.slice(0, 20));
    });

    it('S7.9: an abandoned load starts no further detail requests', async () => {
      await mount();
      void fixture!.componentInstance.selectGeneration(2);
      await new Promise((resolve) => setTimeout(resolve));
      const inFlight = httpMock.match((req) => detailKey(req.url) !== null);
      expect(inFlight.length).toBeGreaterThan(0);
      expect(inFlight.length).toBeLessThan(20);

      await chooseType('dark');
      requested = [];
      inFlight.forEach(respond);
      await settle();

      expect(detailRequests()).toEqual([]);
      expect(cardIds()).toEqual([197, 198]);
    });

    it('S7.7: a partial page is not cached, can be retried and keeps pagination', async () => {
      await mount();
      failedIds.add(30);

      await openPage(2);

      expect(cardIds().length).toBe(19);
      expect(text(byTestId('partial-notice'))).toContain('1 Pokémon');
      expect(TestBed.inject(PokemonCacheService).getPokemon(1, 2)).toBeNull();

      await openPage(3);
      expect(byTestId('partial-notice')).toBeNull();
      await openPage(2);
      failedIds.clear();
      await click(button('Reintentar'));

      expect(cardIds()).toEqual(range(21, 40));
      expect(byTestId('partial-notice')).toBeNull();
    });

    it('S7.7: leaving a search reloads a partial filtered page', async () => {
      await mount();
      failedIds.add(135);
      await chooseType('electric');
      expect(cardIds()).toEqual([125]);

      await search('pikachu');
      failedIds.clear();
      await click(find('.back-button'));

      expect(cardIds()).toEqual(ELECTRIC_GEN1);
    });
  });

  describe('S8 announcements and focus', () => {
    const announcer = (): HTMLElement =>
      find('p[role="status"][data-testid="list-announcer"]');

    async function pressWithFocus(node: HTMLElement): Promise<void> {
      node.focus();
      await click(node);
    }

    it('S8: the error message is an alert', async () => {
      await mount();
      await search('5000');

      expect(text(find('.error p[role="alert"]'))).toBe(NOT_FOUND);
    });

    it('S8: one persistent live region announces filter and search changes', async () => {
      await mount();
      const region = announcer();

      await chooseType('fire');
      expect(text(region)).toContain('20 Pokémon de tipo Fuego en Gen 1');
      expect(byTestId('filter-summary')?.getAttribute('aria-live')).toBe('off');

      await chooseType('dark');
      expect(text(region)).toBe('No hay Pokémon de tipo Siniestro en Gen 1.');
      expect(byTestId('filter-empty')?.getAttribute('aria-live')).toBe('off');

      await search('25');
      expect(text(region)).toContain('Pikachu');
      expect(text(region)).not.toMatch(/#\d/);

      await click(clearFilterButton());
      expect(text(region)).toContain('Filtro quitado');
      expect(announcer()).toBe(region);
    });

    it('S8.7: the generation dropdown returns focus on selection and on Escape', async () => {
      await mount();
      const restore = forceMobileMedia();
      try {
        const dropdown = find('.dropdown-toggle');
        await click(dropdown);
        await pressWithFocus(button('Gen 2', '.dropdown-menu'));
        expect(document.activeElement).toBe(dropdown);

        await click(dropdown);
        const item = button('Gen 3', '.dropdown-menu');
        item.focus();
        item.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
        );
        await settle();
        expect(dropdown.getAttribute('aria-expanded')).toBe('false');
        expect(document.activeElement).toBe(dropdown);
      } finally {
        restore();
      }
    });

    it('S8: focus is restored after clearing, going back and paging filtered results', async () => {
      await mount();
      const content = find('.pokemon-content');

      await search('pikachu');
      await pressWithFocus(find('.clear-button'));
      expect(document.activeElement).withContext('clear').toBe(searchInput());

      await search('pikachu');
      await pressWithFocus(find('.back-button'));
      expect(document.activeElement).withContext('back').toBe(content);

      await search('5000');
      await pressWithFocus(button('Volver a la lista'));
      expect(document.activeElement).withContext('retry').toBe(content);

      await chooseType('water');
      await pressWithFocus(button('2', '.pagination'));
      // S15a: focus follows the view to the start of the results.
      expect(document.activeElement).withContext('pagination').toBe(content);
    });
  });

  async function mount(): Promise<void> {
    fixture = TestBed.createComponent(PokemonComponent);
    await settle();
  }

  async function settle(): Promise<void> {
    for (let round = 0; round < 60; round++) {
      fixture!.detectChanges();
      const pending = takePending();
      if (pending.length === 0) {
        await fixture!.whenStable();
        // Lets deferred work (ngModel writes, zero-delay timers) run.
        await new Promise((resolve) => setTimeout(resolve));
        fixture!.detectChanges();
        const later = takePending();
        if (later.length === 0) {
          return;
        }
        later.forEach(respond);
      } else {
        pending.forEach(respond);
      }
      await fixture!.whenStable();
    }
    throw new Error('HTTP traffic did not settle');
  }

  function takePending(): TestRequest[] {
    return httpMock
      .match(() => true)
      .filter((req) => {
        const url = req.request.urlWithParams;
        requested.push(url);
        const slug = typeSlug(url);
        if (slug && heldTypes.has(slug)) {
          heldRequests.push(req);
          return false;
        }
        return !req.cancelled;
      });
  }

  function respond(req: TestRequest): void {
    const url = req.request.urlWithParams;
    if (req.request.method === 'POST' && url.includes('/search/track')) {
      req.flush('ignored', { status: 500, statusText: 'track skipped' });
      return;
    }
    if (url.startsWith(`${POKEAPI}/pokemon?`)) {
      req.flush({
        count: 1351,
        next: null,
        previous: null,
        results: CATALOG.map(({ id, name }) => ({
          name,
          url: `${POKEAPI}/pokemon/${id}/`,
        })),
      });
      return;
    }

    const slug = typeSlug(url);
    if (slug) {
      const override = typeOverride[slug];
      if (override === 'error') {
        req.flush('boom', { status: 500, statusText: 'Server Error' });
      } else {
        req.flush(override ?? typePayload(slug));
      }
      return;
    }

    const key = detailKey(url);
    if (key !== null) {
      const id = /^\d+$/.test(key) ? Number(key) : idOf(key);
      const exists = id !== null && ((id >= 1 && id <= 1025) || id >= 10001);
      if (failDetails || !exists || failedIds.has(id!)) {
        req.flush('missing', { status: 404, statusText: 'Not Found' });
      } else {
        req.flush(makePokemon(id!));
      }
      return;
    }

    fail(`Unexpected HTTP ${req.request.method} ${url}`);
    req.flush('unexpected', { status: 404, statusText: 'Not Found' });
  }

  function typePayload(slug: string): object {
    const none: object[] = [];
    return {
      name: slug,
      pokemon: (typeIds[slug] ?? []).map((id) => ({
        slot: 1,
        pokemon: { name: nameOf(id), url: `${POKEAPI}/pokemon/${id}/` },
      })),
      damage_relations: {
        double_damage_from: none,
        half_damage_from: none,
        no_damage_from: none,
        double_damage_to: none,
        half_damage_to: none,
        no_damage_to: none,
      },
    };
  }

  function typeRequests(): string[] {
    return requested.map(typeSlug).filter((slug): slug is string => !!slug);
  }

  function detailRequests(): string[] {
    return requested
      .map(detailKey)
      .filter((key): key is string => key !== null);
  }

  function root(): HTMLElement {
    return fixture!.nativeElement as HTMLElement;
  }

  function all(selector: string): HTMLElement[] {
    return Array.from(root().querySelectorAll<HTMLElement>(selector));
  }

  // A detached stand-in keeps a missing control as an assertion failure.
  function find<T extends HTMLElement = HTMLElement>(selector: string): T {
    const node = root().querySelector<T>(selector);
    if (node) {
      return node;
    }
    fail(`Missing element ${selector}`);
    const tag = selector.match(/^[a-z]+/)?.[0] ?? 'div';
    return document.createElement(tag) as T;
  }

  function byTestId(id: string): HTMLElement | null {
    return root().querySelector<HTMLElement>(`[data-testid="${id}"]`);
  }

  function toggle(): HTMLButtonElement {
    return find<HTMLButtonElement>('button[data-testid="stats-toggle"]');
  }

  function typeSelect(): HTMLSelectElement {
    return find<HTMLSelectElement>(
      'select#type-filter[data-testid="type-filter"]',
    );
  }

  function clearFilterButton(): HTMLButtonElement {
    return find<HTMLButtonElement>('button[data-testid="filter-clear"]');
  }

  function searchInput(): HTMLInputElement {
    return find<HTMLInputElement>(
      'input[placeholder="Buscar Pokémon por nombre..."]',
    );
  }

  function button(label: string, scope = ''): HTMLElement {
    const match = all(`${scope} button`).find((node) => text(node) === label);
    if (match) {
      return match;
    }
    fail(`Missing button "${label}"`);
    return document.createElement('button');
  }

  async function click(node: HTMLElement): Promise<void> {
    node.click();
    await settle();
  }

  function openPage(page: number): Promise<void> {
    return click(button(String(page), '.pagination'));
  }

  function openGeneration(gen: number): Promise<void> {
    return click(button(`Gen ${gen}`));
  }

  async function chooseType(slug: string): Promise<void> {
    const select = typeSelect();
    select.value = slug;
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await settle();
  }

  async function typeSearch(query: string): Promise<void> {
    const input = searchInput();
    input.value = query;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
  }

  async function search(query: string): Promise<void> {
    await typeSearch(query);
    searchInput().dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
    );
    await settle();
  }

  function cardIds(): number[] {
    return all('.pokemon-grid a.pokemon-card').map(idFromHref);
  }

  function featuredId(): number | null {
    const card = root().querySelector('a.pokemon-card.featured');
    return card ? idFromHref(card) : null;
  }

  function pageNumbers(): number[] {
    return all('.pagination .page-btn')
      .map(text)
      .filter((label) => /^\d+$/.test(label))
      .map(Number);
  }

  function suggestionIds(): number[] {
    return all('.suggestion-item').map((item) =>
      Number(text(item).match(/#(\d+)/)?.[1]),
    );
  }

  function expectStatsState(on: boolean): void {
    expect(toggle().getAttribute('aria-pressed')).toBe(String(on));
    expect(find('.pokemon-page').classList.contains('stats-visible'))
      .withContext('.pokemon-page.stats-visible')
      .toBe(on);
  }

  function expectUnfilteredGen1(): void {
    expect(typeSelect().value).toBe('');
    expect(cardIds()).toEqual(range(1, 20));
    expect(pageNumbers()).toEqual(range(1, 8));
    expect(byTestId('filter-clear')).toBeNull();
  }
});

function range(start: number, end: number): number[] {
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

function text(node: Element | null): string {
  return (node?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

function idFromHref(card: Element): number {
  return Number((card.getAttribute('href') ?? '').split('/').pop());
}

function typeSlug(url: string): string | null {
  return (
    url.match(/^https:\/\/pokeapi\.co\/api\/v2\/type\/([a-z]+)\/?$/)?.[1] ??
    null
  );
}

function detailKey(url: string): string | null {
  const prefix = `${POKEAPI}/pokemon/`;
  return url.startsWith(prefix)
    ? url.slice(prefix.length).replace(/\/$/, '')
    : null;
}

function idOf(name: string): number | null {
  return CATALOG.find((entry) => entry.name === name)?.id ?? null;
}

function nameOf(id: number): string {
  return CATALOG.find((entry) => entry.id === id)?.name ?? `species-${id}`;
}

function makePokemon(id: number): Pokemon {
  const sprite = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
  return {
    id,
    name: nameOf(id),
    height: 4,
    weight: 60,
    sprites: {
      front_default: sprite,
      front_shiny: sprite,
      other: { 'official-artwork': { front_default: sprite } },
    },
    types: [{ type: { name: 'normal' } }],
    abilities: [{ ability: { name: 'overgrow' }, is_hidden: false }],
    stats: [
      'hp',
      'attack',
      'defense',
      'special-attack',
      'special-defense',
      'speed',
    ].map((name, i) => ({ base_stat: 40 + i, stat: { name } })),
  };
}

function fakeMediaQuery(media: string, matches: boolean): MediaQueryList {
  const noop = (): void => undefined;
  return {
    matches,
    media,
    onchange: null,
    addEventListener: noop,
    removeEventListener: noop,
    addListener: noop,
    removeListener: noop,
    dispatchEvent: () => false,
  } as unknown as MediaQueryList;
}

function walkRules(visit: (rule: CSSRule) => void): void {
  const walk = (rules: CSSRuleList): void => {
    for (const rule of Array.from(rules)) {
      visit(rule);
      const nested = (rule as CSSGroupingRule).cssRules;
      if (nested) {
        walk(nested);
      }
    }
  };
  for (const sheet of Array.from(document.styleSheets)) {
    walk(sheet.cssRules);
  }
}

// Karma cannot hover or Tab, so the pseudo-class is swapped for one that always matches.
function withForcedState<T>(state: string, measure: () => T): T {
  const pattern = new RegExp(`${state}(?![\\w-])`, 'g');
  const restore: Array<[CSSStyleRule, string]> = [];
  walkRules((rule) => {
    if (rule instanceof CSSStyleRule && rule.selectorText.match(pattern)) {
      restore.push([rule, rule.selectorText]);
      rule.selectorText = rule.selectorText.replace(
        pattern,
        `:is(*, ${state})`,
      );
    }
  });
  try {
    return measure();
  } finally {
    restore.forEach(([rule, selector]) => (rule.selectorText = selector));
  }
}

// The dropdown only exists on narrow screens; apply those media rules on any viewport.
function forceMobileMedia(): () => void {
  const restore: Array<[CSSMediaRule, string]> = [];
  walkRules((rule) => {
    if (rule instanceof CSSMediaRule) {
      const max = rule.media.mediaText.match(/max-width:\s*(\d+)px/);
      if (max && Number(max[1]) >= 768) {
        restore.push([rule, rule.media.mediaText]);
        rule.media.mediaText = 'all';
      }
    }
  });
  return () =>
    restore.forEach(([rule, media]) => (rule.media.mediaText = media));
}

function withMobileMedia(measure: () => void): void {
  const restore = forceMobileMedia();
  try {
    measure();
  } finally {
    restore();
  }
}

function channels(color: string): number[] {
  return (color.match(/[\d.]+/g) ?? []).map(Number);
}

function alpha(color: string): number {
  return channels(color)[3] ?? 1;
}

function effectiveBackground(node: Element | null): string {
  for (let current = node; current; current = current.parentElement) {
    const color = getComputedStyle(current).backgroundColor;
    if (alpha(color) > 0) {
      return color;
    }
  }
  return 'rgb(255, 255, 255)';
}

function luminance(color: string): number {
  const [r, g, b] = channels(color)
    .slice(0, 3)
    .map((value) => {
      const c = value / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}
