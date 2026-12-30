import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZoneChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Login } from './login';

const CREAM = 'rgb(255, 235, 167)';
const INDIGO = 'rgb(58, 63, 85)';
const SLATE = 'rgb(42, 43, 56)';
const KHAKI = 'rgb(184, 173, 134)';

describe('Login S8.8 submit button contrast', () => {
  let fixture: ComponentFixture<Login>;
  let submit: HTMLButtonElement;
  let noMotion: HTMLStyleElement;

  beforeEach(async () => {
    localStorage.clear();
    spyOn(window, 'setInterval').and.returnValue(0 as unknown as number);
    noMotion = document.createElement('style');
    noMotion.textContent = '* { transition: none !important; }';
    document.head.appendChild(noMotion);

    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        provideZoneChangeDetection({ eventCoalescing: true }),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Login);
    fixture.detectChanges();
    submit = (fixture.nativeElement as HTMLElement).querySelector(
      'button.btn[type="submit"]',
    ) as HTMLButtonElement;
  });

  afterEach(() => {
    fixture.destroy();
    noMotion.remove();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('S8.8: the disabled submit button is opaque and readable', () => {
    expect(submit.disabled).toBeTrue();

    expectButtonColors(SLATE, KHAKI);
    expect(getComputedStyle(submit).cursor).toBe('not-allowed');
  });

  it('S8.8: the enabled submit button meets contrast at rest', () => {
    fillForm();
    expect(submit.disabled).toBeFalse();

    expectButtonColors(INDIGO, CREAM);
  });

  it('S8.8: the hovered submit button inverts colors and meets contrast', () => {
    fillForm();

    withForcedHover(() => expectButtonColors(CREAM, INDIGO));
  });

  function fillForm(): void {
    const root = fixture.nativeElement as HTMLElement;
    for (const [selector, value] of [
      ['#email', 'qa@gmail.com'],
      ['#password', 'Secret1!'],
    ]) {
      const input = root.querySelector(selector) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    fixture.detectChanges();
  }

  function expectButtonColors(color: string, background: string): void {
    const style = getComputedStyle(submit);
    expect(style.opacity).withContext('opacity').toBe('1');
    expect(style.color).withContext('text color').toBe(color);
    expect(style.backgroundColor).withContext('background').toBe(background);
    expect(contrast(style.color, style.backgroundColor)).toBeGreaterThanOrEqual(
      4.5,
    );
  }
});

// Karma cannot move the pointer, so :hover is swapped for an always-true selector.
function withForcedHover(measure: () => void): void {
  const restore: Array<[CSSStyleRule, string]> = [];
  const walk = (rules: CSSRuleList): void => {
    for (const rule of Array.from(rules)) {
      if (
        rule instanceof CSSStyleRule &&
        rule.selectorText.includes(':hover')
      ) {
        restore.push([rule, rule.selectorText]);
        rule.selectorText = rule.selectorText.replace(
          /:hover/g,
          ':is(*, :hover)',
        );
      }
      const nested = (rule as CSSGroupingRule).cssRules;
      if (nested) {
        walk(nested);
      }
    }
  };
  Array.from(document.styleSheets).forEach((sheet) => walk(sheet.cssRules));
  try {
    measure();
  } finally {
    restore.forEach(([rule, selector]) => (rule.selectorText = selector));
  }
}

function luminance(color: string): number {
  const [r, g, b] = (color.match(/[\d.]+/g) ?? []).slice(0, 3).map((value) => {
    const c = Number(value) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}
