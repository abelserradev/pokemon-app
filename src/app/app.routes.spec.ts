import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideZoneChangeDetection, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { Footer } from './components/footer/footer';
import { Header } from './components/header/header';
import { TeamDetailModalComponent } from './components/team-detail-modal/team-detail-modal';
import { Home } from './pages/home/home';
import { Login } from './pages/login/login';
import { PokemonDetail } from './pages/pokemon-detail/pokemon-detail';
import { PokemonTeams } from './pages/pokemon-teams/pokemon-teams';
import { PokemonComponent } from './pages/pokemon/pokemon.component';
import { Register } from './pages/register/register';
import { Team } from './pages/team/team';
import { Training } from './pages/training/training';

const ROUTE_TITLES: Record<string, string> = {
  home: 'Inicio | Battle Pokemon',
  pokemon: 'Pokédex | Battle Pokemon',
  'pokemon/:id': 'Detalle de Pokémon | Battle Pokemon',
  equipo: 'Mi equipo | Battle Pokemon',
  entrenamiento: 'Entrenamiento | Battle Pokemon',
  equipos: 'Mis equipos | Battle Pokemon',
  login: 'Iniciar sesión | Battle Pokemon',
  register: 'Crear cuenta | Battle Pokemon',
};

const BLUE = 'rgb(1, 68, 113)';
const WHITE = 'rgb(255, 255, 255)';
const YELLOW = 'rgb(245, 208, 95)';
const BROWN = 'rgb(71, 56, 34)';
const CREAM = 'rgb(255, 235, 167)';
const SLATE = 'rgb(42, 43, 56)';

describe('App routes S8 titles and focus indicator', () => {
  let httpMock: HttpTestingController;
  let originalTitle: string;
  let noMotion: HTMLStyleElement;
  let fixtures: ComponentFixture<unknown>[];

  beforeEach(async () => {
    localStorage.clear();
    spyOn(window, 'setInterval').and.returnValue(0 as unknown as number);
    originalTitle = document.title;
    document.title = 'karma';
    fixtures = [];

    noMotion = document.createElement('style');
    noMotion.textContent = '* { transition: none !important; }';
    document.head.appendChild(noMotion);

    await TestBed.configureTestingModule({
      providers: [
        provideZoneChangeDetection({ eventCoalescing: true }),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(routes),
      ],
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    fixtures.forEach((fixture) => fixture.destroy());
    httpMock
      .match(() => true)
      .filter((req) => !req.cancelled)
      .forEach((req) => req.flush({}, { status: 404, statusText: 'drained' }));
    noMotion.remove();
    document.title = originalTitle;
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('S8.3: every route with a component declares its static title', () => {
    const titles: Record<string, unknown> = {};
    for (const route of routes) {
      if (route.component || route.loadComponent) {
        titles[route.path ?? ''] = route.title;
      }
    }

    expect(titles).toEqual(jasmine.objectContaining(ROUTE_TITLES));
    for (const [path, title] of Object.entries(titles)) {
      expect(typeof title)
        .withContext(`title of /${path}`)
        .toBe('string');
    }
  });

  it('S8.3: navigating from /pokemon to /login updates document.title', async () => {
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/pokemon');
    harness.detectChanges();
    expect(document.title).toBe('Pokédex | Battle Pokemon');

    await harness.navigateByUrl('/login');
    harness.detectChanges();
    expect(document.title).toBe('Iniciar sesión | Battle Pokemon');
  });

  it('S8.5: interactive elements get the global two-tone focus indicator', () => {
    const host = document.createElement('div');
    host.innerHTML = `
      <a href="#">a</a><button>b</button><input /><select></select>
      <textarea></textarea><details><summary>s</summary></details>
      <div tabindex="0">d</div>`;
    document.body.appendChild(host);

    try {
      withForcedFocus(() => {
        const controls = host.querySelectorAll(
          'a, button, input, select, textarea, summary, [tabindex]',
        );
        controls.forEach((control) => {
          const style = getComputedStyle(control);
          const name = control.tagName.toLowerCase();
          expect(style.outlineWidth).withContext(name).toBe('3px');
          expect(style.outlineStyle).withContext(name).toBe('solid');
          expect(style.outlineOffset).withContext(name).toBe('2px');
          expect(style.boxShadow)
            .withContext(name)
            .toContain('0px 0px 0px 6px');
          expectFocusColors(control, BLUE, WHITE, name);
        });
      });
    } finally {
      host.remove();
    }
  });

  const darkSurfaces: Array<[string, Type<unknown>, string, string, string]> = [
    ['header', Header, '.header a', YELLOW, BROWN],
    ['footer', Footer, '.footer a', YELLOW, BROWN],
    [
      'generations bar',
      PokemonComponent,
      '.generations-bar button',
      YELLOW,
      BROWN,
    ],
    ['hero', Home, '.hero-section a', YELLOW, BROWN],
    ['login card', Login, '.card input', CREAM, SLATE],
    ['register card', Register, '.card input', CREAM, SLATE],
  ];
  for (const [name, component, selector, outline, shadow] of darkSurfaces) {
    it(`S8.5: focus on the ${name} uses its contrasting colors`, () => {
      const control = mount(component).querySelector(selector);
      expect(control).withContext(selector).not.toBeNull();
      if (control) {
        withForcedFocus(() =>
          expectFocusColors(control, outline, shadow, name),
        );
      }
    });
  }

  const formPages: Array<[string, Type<unknown>]> = [
    ['pokemon', PokemonComponent],
    ['team', Team],
    ['training', Training],
    ['login', Login],
    ['register', Register],
    ['team detail modal', TeamDetailModalComponent],
    ['pokemon teams', PokemonTeams],
  ];
  for (const [name, component] of formPages) {
    it(`S8.6: no ${name} style removes the focus outline`, () => {
      // Creating the component injects its stylesheet; fields hidden behind data are covered too.
      const fixture = TestBed.createComponent(component);
      fixtures.push(fixture);
      const rules = componentRules(fixture.nativeElement as HTMLElement);
      expect(rules.length).withContext(`${name} stylesheet`).toBeGreaterThan(0);

      const offenders = rules
        .filter(removesOutline)
        .map((rule) => rule.selectorText)
        .filter(
          (selector) =>
            !selector.includes('holo-card__canvas') &&
            !selector.includes(':not(:focus-visible)'),
        );
      expect(offenders).toEqual([]);
    });
  }

  it('S8.6: pokemon cards and detail links use the unified focus color', () => {
    // TestBed detaches the previous fixture, so each page is measured while mounted.
    const detail = mount(PokemonDetail).querySelector('.detail-back');
    expect(detail).not.toBeNull();
    if (detail) {
      withForcedFocus(() => {
        expect(getComputedStyle(detail).outlineColor)
          .withContext('detail')
          .toBe(BLUE);
      });
    }

    const page = mount(PokemonComponent).querySelector('.pokemon-content');
    expect(page).not.toBeNull();
    if (page) {
      // The grid needs data; a probe with the same scope attribute gets the card styles.
      const card = document.createElement('a');
      card.className = 'pokemon-card';
      card.href = '/pokemon/1';
      Array.from(page.attributes)
        .filter((attr) => attr.name.startsWith('_ngcontent'))
        .forEach((attr) => card.setAttribute(attr.name, ''));
      page.appendChild(card);

      withForcedFocus(() => {
        expect(getComputedStyle(card).outlineColor)
          .withContext('card')
          .toBe(BLUE);
      });
    }
  });

  function mount(component: Type<unknown>): HTMLElement {
    const fixture = TestBed.createComponent(component);
    fixtures.push(fixture);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }
});

function expectFocusColors(
  control: Element,
  outline: string,
  shadow: string,
  name: string,
): void {
  const style = getComputedStyle(control);
  expect(style.outlineStyle).withContext(`${name} outline`).not.toBe('none');
  expect(style.outlineColor).withContext(`${name} outline color`).toBe(outline);
  expect(style.boxShadow).withContext(`${name} shadow`).toContain(shadow);
}

function styleRules(): CSSStyleRule[] {
  const found: CSSStyleRule[] = [];
  const walk = (rules: CSSRuleList): void => {
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSStyleRule) {
        found.push(rule);
      }
      const nested = (rule as CSSGroupingRule).cssRules;
      if (nested) {
        walk(nested);
      }
    }
  };
  Array.from(document.styleSheets).forEach((sheet) => walk(sheet.cssRules));
  return found;
}

// Karma cannot press Tab; swapping the pseudo-classes lets the browser resolve the cascade.
function withForcedFocus(measure: () => void): void {
  const restore: Array<[CSSStyleRule, string]> = [];
  for (const rule of styleRules()) {
    if (rule.selectorText.includes(':focus')) {
      restore.push([rule, rule.selectorText]);
      rule.selectorText = rule.selectorText.replace(
        /:focus(-visible|-within)?/g,
        (state) => `:is(*, ${state})`,
      );
    }
  }
  try {
    measure();
  } finally {
    restore.forEach(([rule, selector]) => (rule.selectorText = selector));
  }
}

function componentRules(host: HTMLElement): CSSStyleRule[] {
  const scope = Array.from(host.attributes)
    .find((attr) => attr.name.startsWith('_nghost-'))
    ?.name.replace('_nghost-', '');
  if (!scope) {
    return [];
  }
  return styleRules().filter((rule) =>
    new RegExp(`_ng(content|host)-${scope}\\]`).test(rule.selectorText),
  );
}

function removesOutline(rule: CSSStyleRule): boolean {
  const { style } = rule;
  return (
    style.outlineStyle === 'none' ||
    /^(none|0|0px)$/.test(style.outline.trim()) ||
    style.outlineWidth === '0px'
  );
}
