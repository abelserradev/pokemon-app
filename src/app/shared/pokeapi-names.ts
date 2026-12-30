// Official `es` names from PokeAPI /item/{slug}.
const ITEM_NAMES = new Map<string, string>([
  ['fire-stone', 'Piedra Fuego'],
  ['water-stone', 'Piedra Agua'],
  ['thunder-stone', 'Piedra Trueno'],
  ['leaf-stone', 'Piedra Hoja'],
  ['ice-stone', 'Piedra Hielo'],
  ['moon-stone', 'Piedra Lunar'],
  ['sun-stone', 'Piedra Solar'],
  ['shiny-stone', 'Piedra Día'],
  ['dusk-stone', 'Piedra Noche'],
  ['dawn-stone', 'Piedra Alba'],
  ['oval-stone', 'Piedra Oval'],
  ['kings-rock', 'Roca del Rey'],
  ['metal-coat', 'Revest. Metálico'],
  ['dragon-scale', 'Escama Dragón'],
  ['up-grade', 'Mejora'],
  ['dubious-disc', 'Disco Extraño'],
  ['protector', 'Protector'],
  ['electirizer', 'Electrizador'],
  ['magmarizer', 'Magmatizador'],
  ['reaper-cloth', 'Tela Terrible'],
  ['razor-claw', 'Garra Afilada'],
  ['razor-fang', 'Colmillo Agudo'],
  ['deep-sea-tooth', 'Diente Marino'],
  ['deep-sea-scale', 'Escama Marina'],
  ['prism-scale', 'Escama Bella'],
  ['sachet', 'Saquito Fragante'],
  ['whipped-dream', 'Dulce de Nata'],
]);

/** Same result as Angular's titlecase pipe, so names match the detail heading. */
export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
}

/** "rage-fist" → "Rage fist". */
export function readableName(slug: string): string {
  return capitalize(slug.replace(/-/g, ' '));
}

/** "mewtwonite-x" → "Mewtwonite X". */
export function titleName(slug: string): string {
  return slug.split('-').filter(Boolean).map(capitalize).join(' ');
}

export function knownItemName(slug: string): string | undefined {
  return ITEM_NAMES.get(slug);
}

export function itemName(slug: string): string {
  return knownItemName(slug) ?? readableName(slug);
}
