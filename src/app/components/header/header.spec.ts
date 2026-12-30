import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZoneChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Header } from './header';

describe('Header S8 accessibility', () => {
  let fixture: ComponentFixture<Header>;
  let root: HTMLElement;
  let noMotion: HTMLStyleElement;

  beforeEach(async () => {
    localStorage.clear();
    spyOn(window, 'setInterval').and.returnValue(0 as unknown as number);
    noMotion = document.createElement('style');
    noMotion.textContent = '* { transition: none !important; }';
    document.head.appendChild(noMotion);

    await TestBed.configureTestingModule({
      imports: [Header],
      providers: [
        provideZoneChangeDetection({ eventCoalescing: true }),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Header);
    fixture.detectChanges();
    root = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => {
    fixture.destroy();
    noMotion.remove();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('S8.7: the menu button has a Spanish name and reports whether the menu is open', () => {
    const toggle = find('.hamburger-btn');
    expect(toggle.getAttribute('aria-label')).toBe('Menú de navegación');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    press(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    press(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('S8.7: the closed mobile menu is hidden from focus and visible only while open', () => {
    withMobileMedia(() => {
      const menu = find('.mobile-menu');
      const link = find('.mobile-menu a');
      expect(getComputedStyle(menu).visibility).toBe('hidden');
      link.focus();
      expect(document.activeElement).not.toBe(link);

      press(find('.hamburger-btn'));
      expect(getComputedStyle(menu).visibility).toBe('visible');
      link.focus();
      expect(document.activeElement).toBe(link);

      press(find('.hamburger-btn'));
      expect(getComputedStyle(menu).visibility).toBe('hidden');
    });
  });

  it('S8.7: Escape closes the mobile menu and returns focus to its button', () => {
    withMobileMedia(() => {
      const toggle = find('.hamburger-btn');
      press(toggle);
      const link = find('.mobile-menu a');
      link.focus();

      link.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
      fixture.detectChanges();

      expect(toggle.getAttribute('aria-expanded')).toBe('false');
      expect(document.activeElement).toBe(toggle);
    });
  });

  it('S8.7: the mobile menu closes only when focus leaves the header', () => {
    withMobileMedia(() => {
      const toggle = find('.hamburger-btn');
      const outside = document.createElement('button');
      document.body.appendChild(outside);
      try {
        toggle.focus();
        press(toggle);
        const link = find('.mobile-menu a');
        link.focus();
        fixture.detectChanges();
        expect(toggle.getAttribute('aria-expanded')).toBe('true');

        outside.focus();
        fixture.detectChanges();
        expect(toggle.getAttribute('aria-expanded')).toBe('false');
        expect(document.activeElement).toBe(outside);
      } finally {
        outside.remove();
      }
    });
  });

  it('S8.9: the login link keeps at least 4.5:1 against the header', () => {
    const link = find('.btn-login');
    const color = getComputedStyle(link).color;

    expect(contrast(color, effectiveBackground(link))).toBeGreaterThanOrEqual(
      4.5,
    );
  });

  function find(selector: string): HTMLElement {
    const node = root.querySelector<HTMLElement>(selector);
    expect(node).withContext(selector).not.toBeNull();
    return node ?? document.createElement('div');
  }

  function press(node: HTMLElement): void {
    node.click();
    fixture.detectChanges();
  }
});

// The mobile menu is display:none on wide screens, so its media rules are applied here.
function withMobileMedia(measure: () => void): void {
  const restore: Array<[CSSMediaRule, string]> = [];
  for (const sheet of Array.from(document.styleSheets)) {
    for (const rule of Array.from(sheet.cssRules)) {
      if (rule instanceof CSSMediaRule) {
        const max = rule.media.mediaText.match(/max-width:\s*(\d+)px/);
        if (max && Number(max[1]) >= 768) {
          restore.push([rule, rule.media.mediaText]);
          rule.media.mediaText = 'all';
        }
      }
    }
  }
  try {
    measure();
  } finally {
    restore.forEach(([rule, media]) => (rule.media.mediaText = media));
  }
}

function channels(color: string): number[] {
  return (color.match(/[\d.]+/g) ?? []).map(Number);
}

function effectiveBackground(node: Element): string {
  for (
    let current: Element | null = node;
    current;
    current = current.parentElement
  ) {
    const color = getComputedStyle(current).backgroundColor;
    if ((channels(color)[3] ?? 1) > 0) {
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
