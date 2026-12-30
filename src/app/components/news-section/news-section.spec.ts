import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  all,
  atViewport,
  byId,
  contrast,
  find,
  overflowing,
} from '../../testing/dom.fixtures';
import { NewsSection } from './news-section';

describe('NewsSection', () => {
  let root: HTMLElement;

  // No HttpClient provider: any HTTP dependency would fail here.
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [NewsSection],
      providers: [provideRouter([])],
    });
    const fixture = TestBed.createComponent(NewsSection);
    fixture.detectChanges();
    root = fixture.nativeElement;
  });

  it('S12.1: every card shows one artwork and the review date is machine readable', () => {
    for (const card of all(root, byId('news-item'))) {
      expect(all(card, 'img').length).toBe(1);
    }
    expect(
      find(root, `${byId('news-checked')} time`).getAttribute('datetime'),
    ).toBe('2026-12-30');
  });

  it('S12.6: text keeps AA contrast', () => {
    const nodes = all(root, 'h2, h3, p, a');
    expect(nodes.length).toBeGreaterThan(10);
    for (const node of nodes) {
      expect(contrast(node))
        .withContext(node.textContent ?? '')
        .toBeGreaterThanOrEqual(4.5);
    }
  });

  it('S12.6: links are at least 44 px tall', () => {
    const links = all(root, 'a');
    expect(links.length).toBe(8);
    for (const link of links) {
      expect(link.getBoundingClientRect().height)
        .withContext(link.textContent ?? '')
        .toBeGreaterThanOrEqual(44);
    }
  });

  it('S12.6: fits a 360 px screen and stays on three columns on desktop', () => {
    atViewport(root, 360, (copy) => {
      expect(overflowing(find(copy, byId('news')))).toEqual([]);
    });
    atViewport(root, 1280, (copy) => {
      const tops = all(copy, byId('news-item')).map(
        (card) => card.getBoundingClientRect().top,
      );
      expect(new Set(tops).size).toBe(1);
    });
  });
});
