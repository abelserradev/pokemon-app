import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import {
  EnvironmentProviders,
  Provider,
  provideZoneChangeDetection,
} from '@angular/core';
import { ComponentFixture } from '@angular/core/testing';
import { Routes, provideRouter } from '@angular/router';

export function testProviders(
  routes: Routes = [],
): Array<Provider | EnvironmentProviders> {
  return [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideHttpClient(),
    provideHttpClientTesting(),
    provideRouter(routes),
  ];
}

interface JasmineGlobals {
  fail(message: string): void;
  spyOn(
    target: Window,
    method: 'setInterval',
  ): { and: { returnValue(value: unknown): void } };
}

// tsconfig.app.json also type-checks this folder, without Jasmine typings.
const runner = globalThis as unknown as JasmineGlobals;

export function reportFailure(message: string): void {
  runner.fail(message);
}

/** PokemonCacheService starts a cleanup interval that would outlive the spec. */
export function resetBrowserState(): void {
  localStorage.clear();
  runner.spyOn(window, 'setInterval').and.returnValue(0);
}

export function byId(id: string, tag = ''): string {
  return `${tag}[data-testid="${id}"]`;
}

export function text(node: Element | null | undefined): string {
  return (node?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** Joins text nodes with spaces, since sibling spans may have no whitespace between them. */
export function spacedText(node: Element | null | undefined): string {
  if (!node) {
    return '';
  }
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const parts: string[] = [];
  while (walker.nextNode()) {
    parts.push(walker.currentNode.textContent ?? '');
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

export function all<T extends HTMLElement = HTMLElement>(
  scope: ParentNode | null,
  selector: string,
): T[] {
  return scope ? Array.from(scope.querySelectorAll<T>(selector)) : [];
}

export function query<T extends HTMLElement = HTMLElement>(
  scope: ParentNode | null,
  selector: string,
): T | null {
  return scope?.querySelector<T>(selector) ?? null;
}

// A detached stand-in keeps a missing element as an assertion failure.
export function find<T extends HTMLElement = HTMLElement>(
  scope: ParentNode | null,
  selector: string,
  tag?: string,
): T {
  const node = query<T>(scope, selector);
  if (node) {
    return node;
  }
  reportFailure(`Missing element ${selector}`);
  const last = selector.split(/\s+/).pop() ?? '';
  return document.createElement(
    tag ?? last.match(/^[a-z][a-z0-9]*/)?.[0] ?? 'div',
  ) as T;
}

export function follows(first: Element, second: Element): boolean {
  return (
    first.isConnected &&
    second.isConnected &&
    !!(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING)
  );
}

export function labelledBy(node: Element): Element | null {
  const id = node.getAttribute('aria-labelledby');
  return id ? (node.getRootNode() as Document).getElementById(id) : null;
}

export function isDisabled(node: HTMLElement): boolean {
  return (
    node.matches(':disabled') || node.getAttribute('aria-disabled') === 'true'
  );
}

export function setValue(
  control: HTMLInputElement | HTMLSelectElement,
  value: string,
): void {
  control.value = value;
  control.dispatchEvent(new Event('input', { bubbles: true }));
  control.dispatchEvent(new Event('change', { bubbles: true }));
}

/** Both phases, because the app listens on keydown in some places and keyup in others. */
export function pressKey(target: HTMLElement, key: string): void {
  for (const type of ['keydown', 'keyup']) {
    if (target.isConnected) {
      target.dispatchEvent(
        new KeyboardEvent(type, { key, bubbles: true, cancelable: true }),
      );
    }
  }
}

export async function tick(fixture: ComponentFixture<unknown>): Promise<void> {
  fixture.detectChanges();
  await fixture.whenStable();
  // ngModel writes and deferred focus run after the current turn.
  await new Promise((resolve) => setTimeout(resolve));
  fixture.detectChanges();
}

export function expectDecorativeImage(img: Element, src: string): void {
  const expected = { src, alt: '', loading: 'lazy' };
  for (const [name, value] of Object.entries(expected)) {
    const actual = img.getAttribute(name);
    if (actual !== value) {
      reportFailure(`img ${name}: expected "${value}", got "${actual}"`);
    }
  }
  for (const name of ['width', 'height']) {
    if (!(Number(img.getAttribute(name)) > 0)) {
      reportFailure(`img ${name} must be a positive number`);
    }
  }
}

/**
 * Renders a copy of the page in an iframe of the given width, so real media
 * queries and viewport units apply regardless of the Karma window.
 */
export function atViewport(
  root: HTMLElement,
  width: number,
  measure: (copy: HTMLElement) => void,
): void {
  const frame = document.createElement('iframe');
  frame.style.cssText = `width:${width}px;height:800px;border:0;position:absolute;top:0;left:0`;
  document.body.appendChild(frame);
  try {
    const doc = frame.contentDocument!;
    const css = Array.from(document.styleSheets)
      .flatMap((sheet) => Array.from(sheet.cssRules))
      .map((rule) => rule.cssText)
      .join('\n');
    const style = doc.createElement('style');
    style.textContent = `${css}\nhtml{scrollbar-width:none}*{animation:none!important;transition:none!important}`;
    doc.head.appendChild(style);
    const copy = doc.importNode(root, true) as HTMLElement;
    doc.body.appendChild(copy);
    measure(copy);
  } finally {
    frame.remove();
  }
}

/** Lists descendants that stick out of the scope horizontally. */
export function overflowing(scope: HTMLElement): string[] {
  const view = scope.ownerDocument.defaultView!;
  const bounds = scope.getBoundingClientRect();
  const right = Math.min(bounds.right, view.innerWidth);
  const left = Math.max(bounds.left, 0);
  return [scope, ...all(scope, '*')]
    .filter((node) => {
      const box = node.getBoundingClientRect();
      // Screen-reader-only text is commonly parked off screen in a 1px box.
      if (
        box.width <= 1 ||
        view.getComputedStyle(node).visibility === 'hidden'
      ) {
        return false;
      }
      return box.right > right + 1 || box.left < left - 1;
    })
    .map((node) => `${node.tagName}.${node.getAttribute('class') ?? ''}`);
}

function rgba(color: string): number[] {
  const values = (color.match(/[\d.]+/g) ?? []).map(Number);
  return [values[0] ?? 0, values[1] ?? 0, values[2] ?? 0, values[3] ?? 1];
}

function blend(top: number[], bottom: number[]): number[] {
  const a = top[3];
  return [0, 1, 2].map((i) => top[i] * a + bottom[i] * (1 - a)).concat(1);
}

// Returns every candidate background; a gradient contributes each of its stops.
function backgrounds(node: Element): number[][] {
  const layers: number[][] = [];
  let base = [[255, 255, 255, 1]];
  for (
    let current: Element | null = node;
    current;
    current = current.parentElement
  ) {
    const style = getComputedStyle(current);
    const stops = style.backgroundImage.includes('gradient')
      ? (style.backgroundImage.match(/rgba?\([^)]*\)/g) ?? [])
          .map(rgba)
          .filter((stop) => stop[3] === 1)
      : [];
    if (stops.length) {
      base = stops;
      break;
    }
    const color = rgba(style.backgroundColor);
    if (color[3] === 1) {
      base = [color];
      break;
    }
    if (color[3] > 0) {
      layers.push(color);
    }
  }
  return base.map((under) =>
    layers.reduceRight((acc, over) => blend(over, acc), under),
  );
}

function luminance(color: number[]): number {
  const [r, g, b] = color.slice(0, 3).map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrast of the deepest element that carries text inside the node. */
export function contrast(node: Element): number {
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  let target = node;
  while (walker.nextNode()) {
    if (walker.currentNode.textContent?.trim()) {
      target = walker.currentNode.parentElement ?? node;
      break;
    }
  }
  const color = rgba(getComputedStyle(target).color);
  return Math.min(
    ...backgrounds(target).map((back) => {
      const [light, dark] = [
        luminance(blend(color, back)),
        luminance(back),
      ].sort((a, b) => b - a);
      return (light + 0.05) / (dark + 0.05);
    }),
  );
}
