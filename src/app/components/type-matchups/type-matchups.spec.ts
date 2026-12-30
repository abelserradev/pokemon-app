import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { byId, find, query, testProviders } from '../../testing/dom.fixtures';
import { TypeMatchupsComponent } from './type-matchups';

const url = (slug: string) => `https://pokeapi.co/api/v2/type/${slug}`;
const body = (weakTo: string) => ({
  pokemon: [],
  damage_relations: {
    double_damage_from: [{ name: weakTo }],
    half_damage_from: [],
    no_damage_from: [],
  },
});

describe('TypeMatchupsComponent', () => {
  let fixture: ComponentFixture<TypeMatchupsComponent>;
  let http: HttpTestingController;
  let root: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: testProviders() });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TypeMatchupsComponent);
    root = fixture.nativeElement;
  });

  afterEach(() => http.verify());

  function show(types: string[]): void {
    fixture.componentRef.setInput('types', types);
    fixture.detectChanges();
  }

  it('C.3: a new input discards the response of the previous one', () => {
    show(['fire']);
    const late = http.expectOne(url('fire'));
    show(['water']);
    http.expectOne(url('water')).flush(body('grass'));
    late.flush(body('rock'));
    fixture.detectChanges();

    expect(find(root, byId('matchup')).getAttribute('data-type')).toBe('grass');
  });

  it('C.2: retrying keeps keyboard focus inside the block', () => {
    show(['fire']);
    http
      .expectOne(url('fire'))
      .flush('boom', { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    const retry = find(root, byId('matchups-retry', 'button'));
    retry.focus();
    retry.click();
    fixture.detectChanges();

    expect(document.activeElement).toBe(find(root, 'h2'));
    expect(query(root, byId('matchups-loading'))).not.toBeNull();
    http.expectOne(url('fire')).flush(body('rock'));
  });

  it('C.5: badges take the shared type palette', () => {
    show(['fire']);
    http.expectOne(url('fire')).flush(body('water'));
    fixture.detectChanges();

    const badge = find(root, byId('matchup'));
    expect(getComputedStyle(badge).backgroundColor).toBe('rgb(61, 95, 191)');
  });

  it('C.2: the same live region announces the retried result', () => {
    show(['fire']);
    const region = find(root, byId('matchups-announcement'));
    expect(region.getAttribute('aria-live')).toBe('polite');
    http
      .expectOne(url('fire'))
      .flush('boom', { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    expect(region.textContent?.trim()).toBe('');

    find(root, byId('matchups-retry')).click();
    http.expectOne(url('fire')).flush(body('rock'));
    fixture.detectChanges();

    expect(find(root, byId('matchups-announcement'))).toBe(region);
    expect(region.textContent?.trim()).toBe(
      'Debilidades y resistencias cargadas.',
    );
    expect(region.getBoundingClientRect().width).toBeLessThanOrEqual(1);
  });
});
