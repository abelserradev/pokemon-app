import { HttpTestingController } from '@angular/common/http/testing';
import {
  ActiveMember,
  CHARIZARD,
  MountedPage,
  activeMember,
  mountTeamPage,
  setUpTestBed,
  tearDownTestBed,
} from '../../testing/active-team.fixtures';
import { all, atViewport, find, overflowing } from '../../testing/dom.fixtures';
import { pokemonFixture } from '../../testing/pokeapi.fixtures';
import { Team } from './team';

const WIDTHS = [360, 390, 768, 1280];
const TOLERANCE = 1;
const PANEL = '.searched-pokemon';
const STAGE = '.holo-card__stage';
const SEARCH = '.search-btn';

const TEAMS: Array<[string, ActiveMember[]]> = [
  ['an empty team', []],
  ['one member', [activeMember(11, { pokemon_id: CHARIZARD })]],
];

describe('Team B5 layout', () => {
  let http: HttpTestingController;
  let view: MountedPage<Team>;

  beforeEach(() => {
    http = setUpTestBed();
  });

  afterEach(() => tearDownTestBed(http));

  for (const [label, members] of TEAMS) {
    describe(`with ${label} (B5.6)`, () => {
      beforeEach(() => show('pikachu', members));

      it('B5.1: the page does not overflow the viewport', () => {
        eachWidth((copy, context) => {
          const doc = copy.ownerDocument.documentElement;
          expect(doc.scrollWidth - doc.clientWidth)
            .withContext(context)
            .toBe(0);
          expect(overflowing(find(copy, '.team-page')))
            .withContext(context)
            .toEqual([]);
        });
      });

      it('B5.2: the result panel stays centered inside the container', () => {
        eachWidth((copy, context) => {
          const outer = box(copy, '.team-container');
          const panel = box(copy, PANEL);
          const left = panel.left - outer.left;
          const right = outer.right - panel.right;
          expect(Math.min(left, right))
            .withContext(context)
            .toBeGreaterThanOrEqual(-TOLERANCE);
          expect(Math.abs(left - right))
            .withContext(context)
            .toBeLessThanOrEqual(TOLERANCE);
        });
      });

      it('B5.3: card, level and add button fit in the panel', () => {
        eachWidth((copy, context) => {
          expect(outsidePanel(copy)).withContext(context).toEqual([]);
        });
      });

      it('B5.4: search buttons fit and keep a usable width', () => {
        eachWidth((copy, context) => {
          expect(box(copy, SEARCH).right)
            .withContext(context)
            .toBeLessThanOrEqual(
              box(copy, '.team-container').right + TOLERANCE,
            );
          expect(overflowing(find(copy, '.search-container')))
            .withContext(context)
            .toEqual([]);
          for (const selector of [SEARCH, '.clear-button']) {
            expect(box(copy, selector).width)
              .withContext(`${context} ${selector}`)
              .toBeGreaterThanOrEqual(44);
          }
        });
      });

      it('B5.5: desktop keeps its panel and card widths', () => {
        atViewport(view.root, 1280, (copy) => {
          expect(Math.abs(box(copy, PANEL).width - 472)).toBeLessThanOrEqual(
            TOLERANCE,
          );
          expect(
            Math.abs(box(copy, `${PANEL} ${STAGE}`).width - 300),
          ).toBeLessThanOrEqual(TOLERANCE);
        });
      });
    });
  }

  it('V1: one team card stays centered in the team panel', async () => {
    await show('pikachu', [activeMember(11, { pokemon_id: CHARIZARD })]);
    eachWidth((copy, context) => {
      const panel = box(copy, '.team-section');
      const stage = box(copy, `.team-pokemon-item ${STAGE}`);
      const left = stage.left - panel.left;
      const right = panel.right - stage.right;
      expect(Math.abs(left - right))
        .withContext(context)
        .toBeLessThanOrEqual(TOLERANCE);
    });
  });

  it('V4: search suggestions stay within the search field', async () => {
    await show('pikachu', []);
    view.page.searchTerm = 'tyranitar';
    view.page.searchSuggestions = [{ id: 248, name: 'tyranitar' }];
    view.page.showSuggestions = true;
    await view.settle();
    eachWidth((copy, context) => {
      const input = box(copy, '.search-input');
      const dropdown = box(copy, '.suggestions-dropdown');
      expect(dropdown.left)
        .withContext(context)
        .toBeGreaterThanOrEqual(input.left - TOLERANCE);
      expect(dropdown.right)
        .withContext(context)
        .toBeLessThanOrEqual(input.right + TOLERANCE);
    });
  });

  it('B5.3: a long name also fits in the panel', async () => {
    await show('crabominable', []);
    expect(view.root.textContent).toContain('Crabominable');
    eachWidth((copy, context) => {
      expect(outsidePanel(copy)).withContext(context).toEqual([]);
    });
  });

  it('B5.7: overflow is fixed by layout, without clipping or !important', async () => {
    await show('pikachu', []);
    eachWidth((copy, context) => {
      const frameWindow = copy.ownerDocument.defaultView;
      for (const selector of [PANEL, '.search-container']) {
        for (
          let node: HTMLElement | null = find(copy, selector);
          node;
          node = node.parentElement
        ) {
          expect(['hidden', 'clip'])
            .withContext(`${context} ${node.className}`)
            .not.toContain(frameWindow?.getComputedStyle(node).overflowX ?? '');
        }
      }
    });

    const sheets = componentStyles(view.root);
    expect(sheets.length).toBeGreaterThan(0);
    expect(sheets.some((css) => css.includes('!important'))).toBeFalse();
  });

  function eachWidth(
    check: (copy: HTMLElement, context: string) => void,
  ): void {
    for (const width of WIDTHS) {
      atViewport(view.root, width, (copy) => check(copy, `${width}px`));
    }
  }

  async function show(name: string, members: ActiveMember[]): Promise<void> {
    view = await mountTeamPage(http, members);
    view.page.searchTerm = name;
    view.page.searchedPokemon = pokemonFixture(`${name}/25`);
    await view.settle();
  }
});

// Angular scopes a component's styles with the id of its host attribute.
function componentStyles(host: HTMLElement): string[] {
  const contentAttr = Array.from(host.attributes)
    .find((attr) => attr.name.startsWith('_nghost-'))
    ?.name.replace('_nghost-', '_ngcontent-');
  return all(document, 'style')
    .map((sheet) => sheet.textContent ?? '')
    .filter((css) => css.includes(`${contentAttr}]`));
}

function box(scope: HTMLElement, selector: string): DOMRect {
  return find(scope, selector).getBoundingClientRect();
}

function outsidePanel(copy: HTMLElement): string[] {
  const panel = find(copy, PANEL);
  const bounds = panel.getBoundingClientRect();
  return [STAGE, '.holo-card__name', '.level-selector', '.btn-add'].filter(
    (selector) => {
      const inner = box(panel, selector);
      return (
        inner.left < bounds.left - TOLERANCE ||
        inner.right > bounds.right + TOLERANCE
      );
    },
  );
}
