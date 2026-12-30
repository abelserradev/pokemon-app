import { catalogKey } from './natures';

export interface HeldItem {
  readonly slug: string;
  readonly name: string;
}

export type ParsedHeldItem =
  | { readonly valid: true; readonly value: string | null }
  | { readonly valid: false };

/** Size of the backend `held_item` column; the API does not validate it. */
export const HELD_ITEM_MAX_LENGTH = 100;

const FREE_TEXT = /^[a-zA-Z0-9áéíóúÁÉÍÓÚüÜñÑ\s\-_'.]+$/;

// Official `es` names from PokeAPI /item for commonly held items.
const HELD_ITEM_TABLE: ReadonlyArray<[slug: string, name: string]> = [
  ['leftovers', 'Restos'],
  ['life-orb', 'Vidasfera'],
  ['choice-band', 'Cinta Elección'],
  ['choice-specs', 'Gafas Elección'],
  ['choice-scarf', 'Pañuelo Elección'],
  ['focus-sash', 'Banda Aguante'],
  ['assault-vest', 'Chaleco Asalto'],
  ['rocky-helmet', 'Casco Dentado'],
  ['heavy-duty-boots', 'Botas Gruesas'],
  ['eviolite', 'Mineral Evol'],
  ['light-ball', 'Bola Luminosa'],
  ['black-sludge', 'Lodo Negro'],
  ['expert-belt', 'Cinta Experto'],
  ['weakness-policy', 'Seguro Debilidad'],
  ['booster-energy', 'Energía Potenciadora'],
  ['loaded-dice', 'Dado Trucado'],
  ['covert-cloak', 'Capa Furtiva'],
  ['clear-amulet', 'Amuleto Puro'],
  ['air-balloon', 'Globo Helio'],
  ['sitrus-berry', 'Baya Zidra'],
  ['lum-berry', 'Baya Ziuela'],
  ['white-herb', 'Hierba Blanca'],
  ['throat-spray', 'Espray Bucal'],
];

export const HELD_ITEMS: readonly HeldItem[] = HELD_ITEM_TABLE.map(
  ([slug, name]) => ({ slug, name }),
);

const ITEM_BY_KEY = new Map<string, HeldItem>(
  HELD_ITEMS.flatMap((item): Array<[string, HeldItem]> => [
    [item.slug, item],
    [catalogKey(item.name), item],
  ]),
);

export function findHeldItem(
  value: string | null | undefined,
): HeldItem | null {
  return value ? (ITEM_BY_KEY.get(catalogKey(value)) ?? null) : null;
}

/** Spanish name for catalog items; anything else is returned verbatim. */
export function heldItemLabel(value: string | null | undefined): string {
  return findHeldItem(value)?.name ?? value ?? '';
}

/**
 * Turns typed text into the value to store: the slug for catalog items,
 * trimmed free text otherwise (covers Mega Stones and other items) and
 * null when empty.
 */
export function parseHeldItem(text: string): ParsedHeldItem {
  // Composed form so that accents typed as combining marks pass validation.
  const trimmed = text.normalize('NFC').trim();
  if (!trimmed) {
    return { valid: true, value: null };
  }
  const known = findHeldItem(trimmed);
  if (known) {
    return { valid: true, value: known.slug };
  }
  if (trimmed.length > HELD_ITEM_MAX_LENGTH || !FREE_TEXT.test(trimmed)) {
    return { valid: false };
  }
  return { valid: true, value: trimmed };
}
