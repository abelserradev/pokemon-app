import { HttpTestingController } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Header } from './components/header/header';
import { Home } from './pages/home/home';
import { Login } from './pages/login/login';
import { PokemonDetail } from './pages/pokemon-detail/pokemon-detail';
import { PokemonTeams } from './pages/pokemon-teams/pokemon-teams';
import { PokemonComponent } from './pages/pokemon/pokemon.component';
import { Register } from './pages/register/register';
import { Team } from './pages/team/team';
import { Training } from './pages/training/training';
import { atViewport, find, resetBrowserState, testProviders } from './testing/dom.fixtures';

const WIDTHS = [360, 390, 768, 1280];
const TOLERANCE = 0.5;

// Surface that must touch the header edge on each page.
const SURFACES: Array<[string, Type<unknown>, string]> = [
  ['home', Home, '.hero-section'],
  ['pokemon', PokemonComponent, '.generations-bar'],
  ['detail', PokemonDetail, '.pokemon-detail-page'],
  ['team', Team, '.team-page'],
  ['training', Training, '.training-page'],
  ['saved teams', PokemonTeams, '.pokemon-teams-page'],
];

const FORMS: Array<[string, Type<unknown>]> = [
  ['login', Login],
  ['register', Register],
];

describe('Layout under the header', () => {
  let fixtures: ComponentFixture<unknown>[];

  beforeEach(() => {
    resetBrowserState();
    fixtures = [];
    TestBed.configureTestingModule({ providers: testProviders() });
  });

  afterEach(() => {
    fixtures.forEach((fixture) => fixture.destroy());
    TestBed.inject(HttpTestingController)
      .match(() => true)
      .filter((req) => !req.cancelled)
      .forEach((req) => req.flush({}, { status: 404, statusText: 'drained' }));
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  for (const [name, page, surface] of SURFACES) {
    it(`${name} starts right below the header across the full width`, () => {
      eachWidth(page, (copy, context) => {
        const header = find(copy, '.header').getBoundingClientRect();
        const box = find(copy, surface).getBoundingClientRect();
        expect(Math.abs(box.top - header.bottom)).withContext(context).toBeLessThanOrEqual(TOLERANCE);
        expect(Math.abs(box.left - header.left)).withContext(context).toBeLessThanOrEqual(TOLERANCE);
        expect(Math.abs(box.right - header.right)).withContext(context).toBeLessThanOrEqual(TOLERANCE);
      });
    });
  }

  for (const [name, page] of FORMS) {
    it(`${name} keeps its card clear of the header`, () => {
      eachWidth(page, (copy, context) => {
        const header = find(copy, '.header').getBoundingClientRect();
        const card = find(copy, '.card').getBoundingClientRect();
        const space = card.top - header.bottom;
        expect(space).withContext(context).toBeGreaterThanOrEqual(40);
        expect(space).withContext(context).toBeLessThanOrEqual(100);
      });
    });
  }

  it('the header stays on top while scrolling', () => {
    eachWidth(Home, (copy, context) => {
      const view = copy.ownerDocument.defaultView!;
      view.scrollTo(0, 400);
      expect(view.scrollY).withContext(context).toBeGreaterThan(0);
      expect(find(copy, '.header').getBoundingClientRect().top).withContext(context).toBe(0);
      const topmost = copy.ownerDocument.elementFromPoint(5, 5);
      expect(topmost?.closest('.header')).withContext(context).not.toBeNull();
    });
  });

  function mount(component: Type<unknown>): HTMLElement {
    const fixture = TestBed.createComponent(component);
    fixtures.push(fixture);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function eachWidth(page: Type<unknown>, check: (copy: HTMLElement, context: string) => void): void {
    const shell = document.createElement('div');
    const main = document.createElement('main');
    main.appendChild(mount(page));
    shell.append(mount(Header), main);
    for (const width of WIDTHS) {
      atViewport(shell, width, (copy) => check(copy, `${width}px`));
    }
  }
});
