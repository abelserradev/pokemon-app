import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import {
  byId,
  find,
  query,
  resetBrowserState,
  testProviders,
  text,
} from '../../testing/dom.fixtures';
import { FakePokeApi } from '../../testing/pokeapi-server.fixtures';
import { PokemonService } from '../../services/pokemon.service';
import { DETAIL_REQUEST_TIMEOUT_MS } from './pokemon-detail';

describe('PokemonDetail navigation between details', () => {
  let api: FakePokeApi;
  let harness: RouterTestingHarness;
  let scroll: jasmine.Spy;
  let intoView: jasmine.Spy;

  beforeEach(async () => {
    resetBrowserState();
    scroll = spyOn(window, 'scrollTo');
    intoView = spyOn(Element.prototype, 'scrollIntoView');
    TestBed.configureTestingModule({ providers: testProviders(routes) });
    api = new FakePokeApi(TestBed.inject(HttpTestingController));
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    api.drain();
    localStorage.clear();
  });

  const root = () => harness.routeNativeElement as HTMLElement;
  const settle = () => api.settle(harness.fixture);
  const go = async (id: number | string) => {
    await harness.navigateByUrl(`/pokemon/${id}`);
    await settle();
  };
  const followRaichu = () => {
    find(root(), 'a[data-testid="evolution-link"][href="/pokemon/26"]').click();
    return settle();
  };
  const placeHeadingAt = (top: number) =>
    spyOn(
      HTMLHeadingElement.prototype,
      'getBoundingClientRect',
    ).and.returnValue(new DOMRect(0, top, 200, 40));

  for (const held of [false, true]) {
    it(`S16a: entering the detail scrolls to the top without moving focus (held: ${held})`, async () => {
      (document.activeElement as HTMLElement | null)?.blur();
      if (held) {
        api.hold('pokemon/25');
      }
      await go(25);
      expect(scroll).toHaveBeenCalledOnceWith(0, 0);

      api.release('pokemon/25');
      await settle();
      expect(text(find(root(), 'h1'))).toBe('Pikachu');
      expect(document.activeElement).toBe(document.body);
      expect(scroll).toHaveBeenCalledTimes(1);
    });
  }

  it('S9.12: following an evolution link returns to the top and focuses the new heading', async () => {
    placeHeadingAt(150);
    await go(25);
    scroll.calls.reset();

    await followRaichu();

    const heading = find(root(), 'h1');
    expect(text(heading)).toBe('Raichu');
    expect(document.activeElement).toBe(heading);
    expect(scroll).toHaveBeenCalledOnceWith(0, 0);
    expect(intoView).not.toHaveBeenCalled();
  });

  it('S9.12: scrolls to the top as soon as the next load starts', async () => {
    await go(25);
    scroll.calls.reset();
    api.hold('pokemon/26');
    await followRaichu();

    expect(query(root(), '.detail-loading')).not.toBeNull();
    expect(scroll).toHaveBeenCalledOnceWith(0, 0);
  });

  it('S9.12: brings an off-screen heading into view', async () => {
    await go(25);
    placeHeadingAt(window.innerHeight + 50);
    await followRaichu();

    expect(intoView).toHaveBeenCalledOnceWith({ block: 'start' });
    expect(intoView.calls.mostRecent().object).toBe(find(root(), 'h1'));
  });

  it('S9.12: brings a heading hidden under the fixed header into view', async () => {
    await go(25);
    placeHeadingAt(20);
    await followRaichu();

    expect(intoView).toHaveBeenCalledOnceWith({ block: 'start' });
  });

  it('S9.12: keeps focus the user moved during the load', async () => {
    await go(25);
    api.hold('pokemon/26');
    await followRaichu();
    const back = find(root(), '.detail-back');
    back.focus();

    api.release('pokemon/26');
    await settle();

    expect(text(find(root(), 'h1'))).toBe('Raichu');
    expect(document.activeElement).toBe(back);
  });

  it('S9.12: a failed next load focuses the error', async () => {
    await go(25);
    api.fail('pokemon/26');
    await followRaichu();

    const error = find(root(), '.detail-error');
    expect(error.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(error);
  });

  it('S5k: the error keeps its text and link and offers a retry', async () => {
    api.fail('pokemon/25');
    await go(25);
    const error = find(root(), '.detail-error');
    expect(text(find(error, 'p'))).toBe('No se encontró este Pokémon.');
    expect(text(find(error, 'a[href="/pokemon"]'))).toBe('Volver a Pokemon');

    api.heal('pokemon/25');
    const retry = find(error, byId('detail-retry', 'button'));
    expect(text(retry)).toBe('Reintentar');
    retry.focus();
    retry.click();
    await settle();

    expect(document.activeElement).toBe(find(root(), 'h1'));
    expect(TestBed.inject(Router).url).toBe('/pokemon/25');
  });

  it('S5k: an invalid id offers no retry', async () => {
    await go('abc');
    expect(query(root(), '.detail-error')).not.toBeNull();
    expect(query(root(), byId('detail-retry'))).toBeNull();
  });

  const captureTimers = (): Array<() => void> => {
    const timers: Array<() => void> = [];
    // rxjs timeouts run on setInterval, already stubbed by resetBrowserState.
    (window.setInterval as unknown as jasmine.Spy).and.callFake(
      (handler: () => void, delay?: number) => {
        if (delay === DETAIL_REQUEST_TIMEOUT_MS) {
          timers.push(handler);
        }
        return 0;
      },
    );
    return timers;
  };

  it('S16d: returning to a detail that timed out sends a fresh request', async () => {
    const timers = captureTimers();
    api.hold('pokemon/26');
    await go(26);
    timers[0]();
    await settle();

    await go(25);
    await go(26);
    expect(api.calls('pokemon/26').length).toBe(2);
  });

  it('S16d: a hung load times out and retrying sends a fresh request by id', async () => {
    const timers = captureTimers();
    api.hold('pokemon/26');
    await go(26);
    const service = TestBed.inject(PokemonService);
    const byName = spyOn(service, 'getPokemonByName').and.callThrough();
    const byIdLookup = spyOn(service, 'getPokemonById').and.callThrough();
    expect(query(root(), '.detail-loading')).not.toBeNull();
    expect(timers.length).toBe(1);

    timers[0]();
    await settle();
    expect(query(root(), '.detail-error')).not.toBeNull();

    find(root(), byId('detail-retry')).click();
    await settle();
    expect(api.calls('pokemon/')).toEqual(['pokemon/26', 'pokemon/26']);
    expect(byIdLookup).toHaveBeenCalledOnceWith(26);
    expect(byName).not.toHaveBeenCalled();

    api.release('pokemon/26');
    await settle();
    expect(text(find(root(), 'h1'))).toBe('Raichu');
  });
});
