import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest
} from '@angular/common/http/testing';
import { provideZoneChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { Pokemon } from '../../models/pokemon.model';

const POKEAPI = 'https://pokeapi.co/api/v2';
const POKEAPI_COUNT = 1351;
const NATIONAL_LAST_ID = 1025;
const ART_HOST = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon';

const SPECIES1_FRONT = `${ART_HOST}/1.png`;

describe('Pokemon detail S5 artwork, types, abilities, stats and team link', () => {
  let httpMock: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    localStorage.clear();
    spyOn(window, 'setInterval').and.returnValue(0 as unknown as number);

    await TestBed.configureTestingModule({
      providers: [
        provideZoneChangeDetection({ eventCoalescing: true }),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(routes)
      ]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    drainOutstandingRequests();
    httpMock.verify();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('S5c: /pokemon/25 shows the official pikachu artwork and the name as alt', async () => {
    await openDetail('/pokemon/25');

    const artwork = artworkImage('pikachu');
    expect(artwork).withContext('pikachu artwork image').toBeTruthy();
    if (!artwork) {
      return;
    }
    expect(artwork.getAttribute('src') || artwork.src).toContain('official-artwork/25.png');
    expect((artwork.getAttribute('alt') || '').toLowerCase()).toBe('pikachu');
  });

  it('S5c-fallback: without official artwork the detail falls back to the front sprite', async () => {
    await openDetail('/pokemon/1', { omitOfficialArt: true });

    const artwork = artworkImage('species-1') || artworkImage('Species-1');
    expect(artwork).withContext('fallback sprite image').toBeTruthy();
    if (!artwork) {
      return;
    }
    expect(artwork.getAttribute('src') || artwork.src).toContain(SPECIES1_FRONT);
    expect((artwork.getAttribute('alt') || '').toLowerCase()).toContain('species-1');
  });

  it('S5d: /pokemon/25 shows pikachu types', async () => {
    await openDetail('/pokemon/25');

    const text = visibleText().toLowerCase();
    expect(text).toContain('electric');
  });

  it('S5e: abilities are listed and the hidden one is labeled Oculta', async () => {
    await openDetail('/pokemon/25');

    const text = visibleText();
    expect(text.toLowerCase()).toContain('static');
    expect(text.toLowerCase()).toContain('lightning-rod');
    expect(text).toContain('Oculta');
  });

  it('S5f: the six base stats and values are visible without hover', async () => {
    await openDetail('/pokemon/25');

    const expected: Array<[string, string]> = [
      ['HP', '35'],
      ['Ataque', '55'],
      ['Defensa', '40'],
      ['Ataque Especial', '50'],
      ['Defensa Especial', '50'],
      ['Velocidad', '90']
    ];

    for (const [label, value] of expected) {
      const node = visibleStatNode(label, value);
      expect(node).withContext(`${label} ${value} visible without hover`).toBeTruthy();
      expect(isShownWithoutHover(node!))
        .withContext(`${label} must not wait for hover`)
        .toBeTrue();
    }
  });

  it('S5g: Ver shiny switches to the shiny official artwork and a second activation restores it', async () => {
    await openDetail('/pokemon/25');

    const shiny = findControlNamed('Ver shiny');
    expect(shiny).withContext('control named Ver shiny').toBeTruthy();
    const stateBefore = controlState(shiny!);

    if (!shiny) {
      return;
    }
    shiny.click();
    harness.detectChanges();

    const shinyArt = artworkImage('pikachu');
    expect(shinyArt).toBeTruthy();
    expect(shinyArt!.getAttribute('src') || shinyArt!.src).toContain(
      'official-artwork/shiny/25.png'
    );
    expect(controlState(shiny))
      .withContext('Ver shiny must expose its toggled state')
      .not.toBe(stateBefore);

    shiny.click();
    harness.detectChanges();

    const restored = artworkImage('pikachu');
    expect(restored).toBeTruthy();
    expect(restored!.getAttribute('src') || restored!.src).toContain('official-artwork/25.png');
    expect(restored!.getAttribute('src') || restored!.src).not.toContain(
      'official-artwork/shiny/25.png'
    );
  });

  it('S5h: Agregar al equipo points at /equipo with pokemon=pikachu', async () => {
    await openDetail('/pokemon/25');

    const link = teamLink();
    expect(link).withContext('link Agregar al equipo').toBeTruthy();
    if (!link) {
      return;
    }
    const href = link.getAttribute('href') || '';
    expect(href).toContain('/equipo');
    expect(decodeURIComponent(href)).toContain('pokemon=pikachu');
  });

  it('S5k: unknown id /pokemon/999999 shows a visible error and a control back to /pokemon', async () => {
    await openDetail('/pokemon/999999', { missing: true });

    const text = visibleText();
    expect(text.trim().length)
      .withContext('unknown id must not leave a silent empty ficha')
      .toBeGreaterThan(0);
    expect(visibleError()).withContext('visible error for unknown pokemon').toBeTruthy();
    expect(backToListControl()).withContext('control that returns to /pokemon').toBeTruthy();
  });

  it('a slower previous id does not replace the pokemon currently in the route', async () => {
    await navigateOrFail('/pokemon/25');
    harness.detectChanges();
    const firstWave = httpMock.match((req) => req.url.includes('/pokemon/25'));
    expect(firstWave.length).withContext('first detail request').toBeGreaterThan(0);

    await navigateOrFail('/pokemon/1');
    harness.detectChanges();

    const secondWave = httpMock.match((req) => req.url.includes('/pokemon/1'));
    expect(secondWave.length).withContext('current detail request').toBeGreaterThan(0);
    secondWave.forEach((req) => req.flush(makeDetailPokemon(1, 'species-1')));
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();

    // The earlier id answers after the current one; that late payload must not win.
    firstWave
      .filter((req) => !req.cancelled)
      .forEach((req) => req.flush(makeDetailPokemon(25, 'pikachu')));
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();

    const heading = (root().querySelector('h1')?.textContent || '').trim().toLowerCase();
    expect(heading).toContain('species-1');
    expect(heading).not.toContain('pikachu');
  });

  it('S5 contrast: team link, shiny control and normal fire water badges meet 4.5:1', async () => {
    await openDetail('/pokemon/25');

    const team = root().querySelector('.team-link') as HTMLElement | null;
    const shiny = root().querySelector('.shiny-toggle') as HTMLElement | null;
    expect(team).withContext('team link').toBeTruthy();
    expect(shiny).withContext('shiny toggle').toBeTruthy();
    expect(contrastRatio(team!)).withContext('Agregar al equipo contrast').toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(shiny!)).withContext('Ver shiny contrast').toBeGreaterThanOrEqual(4.5);

    const renderedBadge = root().querySelector('.type-badge');
    const encapsulation = renderedBadge
      ? Array.from(renderedBadge.attributes).find((attr) => attr.name.startsWith('_ngcontent'))
      : undefined;

    for (const typeName of ['normal', 'fire', 'water']) {
      const badge = document.createElement('span');
      badge.className = `type-badge type-${typeName}`;
      badge.textContent = typeName;
      if (encapsulation) {
        badge.setAttribute(encapsulation.name, '');
      }
      root().appendChild(badge);
      expect(contrastRatio(badge))
        .withContext(`${typeName} badge contrast`)
        .toBeGreaterThanOrEqual(4.5);
      badge.remove();
    }
  });

  it('S5l: detail has a control back to /pokemon and keeps the saved generation and page', async () => {
    await openList();
    await openGeneration('Gen 2');
    await openPage('2');
    expect(visibleText()).toContain('Species-172');

    await openDetail('/pokemon/25');
    const back = backToListControl();
    expect(back).withContext('detail control back to /pokemon').toBeTruthy();
    if (!back) {
      return;
    }
    back.click();
    harness.detectChanges();
    await settleHttp();
    // Clicking the back link does not await the router the way navigateByUrl does.
    await waitForListText('Species-172');

    expect(TestBed.inject(Router).url.split('?')[0]).toBe('/pokemon');
    const restoredCards = Array.from(root().querySelectorAll('h3')).map((heading) =>
      (heading.textContent || '').trim()
    );
    expect(restoredCards).toContain('Species-172');
    expect(restoredCards).not.toContain('Species-1');
  });

  async function openList(): Promise<void> {
    await navigateOrFail('/pokemon');
    await settleHttp();
  }

  async function openDetail(
    url: string,
    options: { omitOfficialArt?: boolean; missing?: boolean } = {}
  ): Promise<void> {
    detailOptions = options;
    await navigateOrFail(url);
    await settleHttp();
  }

  async function navigateOrFail(url: string): Promise<void> {
    try {
      await harness.navigateByUrl(url);
      harness.detectChanges();
    } catch (error) {
      throw new Error(`route ${url} is not available yet: ${String(error)}`);
    }
  }

  async function openGeneration(label: string): Promise<void> {
    const button = findButton(label);
    expect(button).withContext(`generation control ${label}`).toBeTruthy();
    button!.click();
    harness.detectChanges();
    await settleHttp();
  }

  async function openPage(label: string): Promise<void> {
    const button = findButton(label);
    expect(button).withContext(`page button ${label}`).toBeTruthy();
    button!.click();
    harness.detectChanges();
    await settleHttp();
  }

  async function waitForListText(snippet: string): Promise<void> {
    for (let round = 0; round < 40; round++) {
      harness.detectChanges();
      if (visibleText().includes(snippet)) {
        return;
      }
      await settleHttp();
    }
  }

  async function settleHttp(): Promise<void> {
    for (let round = 0; round < 60; round++) {
      harness.detectChanges();
      const pending = httpMock.match(() => true);
      if (pending.length === 0) {
        await Promise.resolve();
        await harness.fixture.whenStable();
        harness.detectChanges();
        const later = httpMock.match(() => true);
        if (later.length === 0) {
          return;
        }
        later.forEach((req) => respond(req));
        await Promise.resolve();
        await harness.fixture.whenStable();
        continue;
      }

      pending.forEach((req) => respond(req));
      await Promise.resolve();
      await harness.fixture.whenStable();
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

    if (req.request.method === 'GET' && /\/type\/[a-z]+\/?$/.test(url)) {
      req.flush({
        pokemon: [],
        damage_relations: {
          double_damage_from: [],
          half_damage_from: [],
          no_damage_from: [],
          double_damage_to: [],
          half_damage_to: [],
          no_damage_to: []
        }
      });
      return;
    }

    const named = url.match(/\/pokemon\/([a-z0-9-]+)\/?$/i);
    if (named && !/^\d+$/.test(named[1])) {
      const formName = named[1].toLowerCase();
      const formId = formName === 'pikachu' ? 25 : formName === 'venusaur-mega' ? 10033 : 1;
      req.flush(makeDetailPokemon(formId, formName));
      return;
    }

    const idMatch = url.match(/\/pokemon\/(\d+)\/?$/);
    if (idMatch) {
      const id = Number(idMatch[1]);
      if (detailOptions.missing || id === 999999 || id < 1 || (id > NATIONAL_LAST_ID && id < 10001)) {
        req.flush('missing', { status: 404, statusText: 'Not Found' });
        return;
      }
      req.flush(
        makeDetailPokemon(id, speciesName(id), {
          omitOfficialArt: detailOptions.omitOfficialArt === true && id === 1
        })
      );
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

  function root(): HTMLElement {
    const routeRoot = harness.routeNativeElement as HTMLElement | null;
    expect(routeRoot).withContext('detail route must render a page').toBeTruthy();
    return routeRoot as HTMLElement;
  }

  function visibleText(): string {
    return (root().textContent || '').replace(/\s+/g, ' ');
  }

  function artworkImage(name: string): HTMLImageElement | undefined {
    const needle = name.toLowerCase();
    const images = Array.from(root().querySelectorAll('img')) as HTMLImageElement[];
    return images.find((img) => (img.getAttribute('alt') || '').toLowerCase() === needle);
  }

  function findButton(label: string): HTMLButtonElement | undefined {
    const buttons = Array.from(root().querySelectorAll('button')) as HTMLButtonElement[];
    return buttons.find((button) => (button.textContent || '').trim() === label);
  }

  function findControlNamed(label: string): HTMLElement | undefined {
    const nodes = Array.from(
      root().querySelectorAll('button, a, [role="button"], [role="switch"], input')
    ) as HTMLElement[];
    return nodes.find((node) => {
      const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
      const aria = (node.getAttribute('aria-label') || '').trim();
      return text === label || aria === label;
    });
  }

  function teamLink(): HTMLAnchorElement | undefined {
    const links = Array.from(root().querySelectorAll('a')) as HTMLAnchorElement[];
    return links.find((link) => (link.textContent || '').replace(/\s+/g, ' ').trim() === 'Agregar al equipo');
  }

  function backToListControl(): HTMLElement | undefined {
    const links = Array.from(root().querySelectorAll('a')) as HTMLAnchorElement[];
    const link = links.find((node) => {
      const href = node.getAttribute('href') || '';
      return href === '/pokemon' || href.endsWith('/pokemon');
    });
    if (link) {
      return link;
    }

    const buttons = Array.from(root().querySelectorAll('button, [role="button"]')) as HTMLElement[];
    return buttons.find((node) => {
      const text = (node.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
      return text.includes('volver') && text.includes('pokemon');
    });
  }

  function visibleError(): boolean {
    const alert = root().querySelector('[role="alert"]');
    if (alert && (alert.textContent || '').trim().length > 0) {
      return true;
    }
    const text = visibleText().toLowerCase();
    return (
      text.includes('error') ||
      text.includes('no se') ||
      text.includes('no encontrado') ||
      text.includes('no existe')
    );
  }

  function visibleStatNode(label: string, value: string): HTMLElement | undefined {
    const nodes = Array.from(root().querySelectorAll('div, li, p, span, dt, dd')) as HTMLElement[];
    return nodes.find((node) => {
      const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
      return text.includes(label) && text.includes(value);
    });
  }

  function isShownWithoutHover(node: HTMLElement): boolean {
    let current: HTMLElement | null = node;
    while (current) {
      const style = getComputedStyle(current);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
        return false;
      }
      current = current.parentElement;
    }
    return true;
  }

  function contrastRatio(node: HTMLElement): number {
    const style = getComputedStyle(node);
    const foreground = relativeLuminance(style.color);
    const background = relativeLuminance(style.backgroundColor);
    const lighter = Math.max(foreground, background);
    const darker = Math.min(foreground, background);
    return (lighter + 0.05) / (darker + 0.05);
  }

  function relativeLuminance(color: string): number {
    const channels = color.match(/[\d.]+/g)?.map(Number) ?? [];
    const [red, green, blue] = channels;
    const linear = [red, green, blue].map((channel) => {
      const scaled = channel / 255;
      return scaled <= 0.04045 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  }

  function controlState(control: HTMLElement): string {
    return [
      control.getAttribute('aria-pressed'),
      control.getAttribute('aria-checked'),
      control.getAttribute('aria-expanded'),
      (control as HTMLInputElement).checked === true ? 'checked' : '',
      (control.textContent || '').replace(/\s+/g, ' ').trim()
    ].join('|');
  }
});

let detailOptions: { omitOfficialArt?: boolean; missing?: boolean } = {};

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

function catalogResults(): Array<{ name: string; url: string }> {
  const results: Array<{ name: string; url: string }> = [];
  for (let id = 1; id <= 191; id++) {
    results.push({
      name: speciesName(id),
      url: `${POKEAPI}/pokemon/${id}/`
    });
  }
  results.push({
    name: 'venusaur-mega',
    url: `${POKEAPI}/pokemon/10033/`
  });
  return results;
}

function makeDetailPokemon(
  id: number,
  name: string,
  options: { omitOfficialArt?: boolean } = {}
): Pokemon {
  const officialDefault = `${ART_HOST}/other/official-artwork/${id}.png`;
  const officialShiny = `${ART_HOST}/other/official-artwork/shiny/${id}.png`;
  const sprites: Pokemon['sprites'] = {
    front_default: `${ART_HOST}/${id}.png`,
    front_shiny: `${ART_HOST}/shiny/${id}.png`,
    other: {
      'official-artwork': {
        front_default: options.omitOfficialArt ? '' : officialDefault
      }
    }
  };

  // Detail fixtures must carry shiny official art even though the list helper omits it.
  (sprites.other['official-artwork'] as { front_default: string; front_shiny?: string }).front_shiny =
    options.omitOfficialArt ? '' : officialShiny;

  const isPikachu = name === 'pikachu' || id === 25;
  return {
    id,
    name,
    height: 4,
    weight: 60,
    sprites,
    types: isPikachu ? [{ type: { name: 'electric' } }] : [{ type: { name: 'grass' } }],
    abilities: isPikachu
      ? [
          { ability: { name: 'static' }, is_hidden: false },
          { ability: { name: 'lightning-rod' }, is_hidden: true }
        ]
      : [
          { ability: { name: 'overgrow' }, is_hidden: false },
          { ability: { name: 'chlorophyll' }, is_hidden: true }
        ],
    stats: isPikachu
      ? [
          { base_stat: 35, stat: { name: 'hp' } },
          { base_stat: 55, stat: { name: 'attack' } },
          { base_stat: 40, stat: { name: 'defense' } },
          { base_stat: 50, stat: { name: 'special-attack' } },
          { base_stat: 50, stat: { name: 'special-defense' } },
          { base_stat: 90, stat: { name: 'speed' } }
        ]
      : [
          { base_stat: 45, stat: { name: 'hp' } },
          { base_stat: 49, stat: { name: 'attack' } },
          { base_stat: 49, stat: { name: 'defense' } },
          { base_stat: 65, stat: { name: 'special-attack' } },
          { base_stat: 65, stat: { name: 'special-defense' } },
          { base_stat: 45, stat: { name: 'speed' } }
        ]
  };
}
