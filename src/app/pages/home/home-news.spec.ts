import { HttpTestingController } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { PokemonService } from '../../services/pokemon.service';
import {
  all,
  atViewport,
  byId,
  expectDecorativeImage,
  find,
  follows,
  labelledBy,
  overflowing,
  query,
  resetBrowserState,
  testProviders,
  text,
  tick,
} from '../../testing/dom.fixtures';
import { artwork } from '../../testing/pokeapi.fixtures';

@Component({ template: '' })
class DetailStub {}

const NEWS = [
  {
    id: 'za',
    title: 'Leyendas Pokémon: Z-A y Megadimensión',
    body: 'La aventura transcurre en Ciudad Luminalia y recupera la megaevolución. El contenido descargable Megadimensión añade una historia posterior a la principal, con Mega-Raichu X y Mega-Raichu Y.',
    links: [
      ['Mega-Raichu X', 10304],
      ['Mega-Raichu Y', 10305],
    ] as Array<[string, number]>,
    source: 'https://legends.pokemon.com/es-es/dlc',
  },
  {
    id: 'champions',
    title: 'Pokémon Champions: reglamento M-D',
    body: 'Disponible en Nintendo Switch desde abril de 2026 y en móviles desde junio de 2026. El reglamento M-D de combates clasificatorios va del 2 de diciembre de 2026 al 3 de marzo de 2027 e incorpora, entre otras, a Mega-Latias y Mega-Latios.',
    links: [
      ['Mega-Latias', 10062],
      ['Mega-Latios', 10063],
    ] as Array<[string, number]>,
    source: 'https://champions-news.pokemon-home.com/es/page/878.html',
  },
  {
    id: 'pokopia',
    title: 'Pokémon Pokopia',
    body: 'Juegas como Ditto y construyes una vida nueva junto a los Pokémon. Su pase de expansión es un contenido descargable de pago disponible en Nintendo eShop.',
    links: [['Ditto', 132]] as Array<[string, number]>,
    source: 'https://pokopia.pokemon.com/es-es/',
  },
];

describe('Home S12 news', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let pokemonServiceBuilt: boolean;

  beforeEach(async () => {
    resetBrowserState();
    pokemonServiceBuilt = false;
    TestBed.configureTestingModule({
      providers: [
        ...testProviders([
          { path: 'pokemon/:id', component: DetailStub },
          ...routes,
        ]),
        {
          provide: PokemonService,
          useFactory: () => {
            pokemonServiceBuilt = true;
            return {};
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/home');
    await tick(harness.fixture);
  });

  afterEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('S12.1: shows the three news cards between the hero and the features', () => {
    const section = news();
    const heading = labelledBy(section);
    expect(heading?.tagName).toBe('H2');
    expect(text(heading)).toBe('Novedades');
    expect(follows(find(root(), '.hero-section'), section)).toBeTrue();
    expect(follows(section, find(root(), '.features-section'))).toBeTrue();

    expect(cards().map((c) => c.getAttribute('data-news-id'))).toEqual(
      NEWS.map((n) => n.id),
    );
    for (const item of NEWS) {
      expect(text(find(card(item.id), 'h3'))).toBe(item.title);
      expect(all(card(item.id), 'p').map(text)).toContain(item.body);
    }
    expect(text(find(root(), byId('news-checked')))).toBe(
      'Información revisada el 30 de diciembre de 2026.',
    );
  });

  it('S12.1: optional images are decorative artwork of the first link', () => {
    expect(cards().length).toBe(NEWS.length);
    for (const item of NEWS) {
      all(query(root(), cardSelector(item.id)), 'img').forEach((img) =>
        expectDecorativeImage(img, artwork(item.links[0][1])),
      );
    }
  });

  it('S12.2: internal links point to the detail pages', () => {
    for (const item of NEWS) {
      const links = all(card(item.id), byId('news-link', 'a')).map((a) => [
        text(a),
        a.getAttribute('href'),
        a.getAttribute('aria-label'),
      ]);
      expect(links).toEqual(
        item.links.map(([label, id]) => [
          label,
          `/pokemon/${id}`,
          `Ver ficha de ${label}`,
        ]),
      );
    }
  });

  it('S12.2: internal links navigate with the router', async () => {
    const link = find(card('za'), byId('news-link', 'a'));
    const event = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      button: 0,
    });
    let handled = false;
    // Stops a plain anchor from unloading the Karma page.
    const guard = (e: Event): void => {
      handled = e.defaultPrevented;
      e.preventDefault();
    };
    document.addEventListener('click', guard);
    link.dispatchEvent(event);
    document.removeEventListener('click', guard);
    await tick(harness.fixture);

    expect(handled).withContext('router handled the click').toBeTrue();
    expect(TestBed.inject(Router).url).toBe('/pokemon/10304');
  });

  it('S12.3: each source opens the official page safely in a new tab', () => {
    for (const item of NEWS) {
      const source = find(card(item.id), byId('news-source', 'a'));
      expect(text(source)).toBe('Fuente oficial');
      expect(source.getAttribute('href')).toBe(item.source);
      expect(source.getAttribute('target')).toBe('_blank');
      expect((source.getAttribute('rel') ?? '').split(/\s+/).sort()).toEqual([
        'noopener',
        'noreferrer',
      ]);
      expect(source.getAttribute('aria-label')).toBe(
        `Fuente oficial de ${item.title} (se abre en otra pestaña)`,
      );
    }
  });

  it('S12.4: the news are static', () => {
    news();
    expect(http.match(() => true).map((r) => r.request.url)).toEqual([]);
    expect(pokemonServiceBuilt)
      .withContext('PokemonService injected')
      .toBeFalse();
  });

  it('S12.5: the hero and the three feature cards remain', () => {
    expect(text(query(root(), '.hero-section h1'))).toBe('Battle Pokemon');
    expect(
      all(root(), '.hero-section a').map((a) => a.getAttribute('href')),
    ).toEqual(['/pokemon', '/equipo']);
    expect(all(root(), '.features-section .feature-card h3').map(text)).toEqual(
      ['Explorar', 'Construir', 'Entrenar'],
    );
  });

  it('S12.6: cards use the home palette and not .feature-card', () => {
    const section = news();
    expect(all(section, '.feature-card').length).toBe(0);
    const item = card('za');
    const title = getComputedStyle(find(item, 'h3'));
    const body = getComputedStyle(find(item, 'p'));
    expect(title.color).toBe('rgb(245, 208, 95)');
    expect(body.color).toBe('rgb(255, 255, 255)');
    expect(body.whiteSpace).not.toBe('nowrap');

    const painted: string[] = [];
    for (
      let el: Element | null = item;
      el && section.contains(el);
      el = el.parentElement
    ) {
      const style = getComputedStyle(el);
      painted.push(style.backgroundColor, style.backgroundImage);
    }
    expect(painted.join(' ')).toMatch(/rgba?\((7, 24, 46|71, 56, 34)[,)]/);
  });

  it('S12.6: the grid collapses to one column at 390 px without overflow', () => {
    news();
    atViewport(root(), 1280, (copy) => {
      const lefts = all(copy, byId('news-item')).map(
        (c) => c.getBoundingClientRect().left,
      );
      expect(new Set(lefts).size)
        .withContext('desktop columns')
        .toBeGreaterThan(1);
    });
    atViewport(root(), 390, (copy) => {
      const boxes = all(copy, byId('news-item')).map((c) =>
        c.getBoundingClientRect(),
      );
      expect(boxes.length).toBe(3);
      for (let i = 1; i < boxes.length; i++) {
        expect(boxes[i].left).toBeCloseTo(boxes[0].left, 0);
        expect(boxes[i].top).toBeGreaterThanOrEqual(boxes[i - 1].bottom - 1);
      }
      expect(overflowing(find(copy, byId('news')))).toEqual([]);
    });
  });

  function root(): HTMLElement {
    return harness.routeNativeElement as HTMLElement;
  }

  function news(): HTMLElement {
    return find(root(), byId('news', 'section'));
  }

  function cards(): HTMLElement[] {
    return all(root(), byId('news-item', 'article'));
  }

  function cardSelector(id: string): string {
    return `${byId('news-item', 'article')}[data-news-id="${id}"]`;
  }

  function card(id: string): HTMLElement {
    return find(root(), cardSelector(id));
  }
});
