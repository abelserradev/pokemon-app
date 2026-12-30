import { FormTrigger, PokemonSpecies } from '../models/pokeapi-extra.model';
import { capitalize, knownItemName, titleName } from './pokeapi-names';

export type FormKind = 'base' | 'mega' | 'gmax' | 'regional';

export interface FormOption {
  id: number;
  kind: FormKind;
  label: string;
}

interface Classified {
  kind: FormKind;
  label: string;
}

const MEGA = /(?:^|(.+)-)mega(?:-([xyz]))?$/;
const GMAX = /(?:^|(.+)-)gmax$/;
const REGIONAL =
  /^(alola|galar|hisui|paldea)(?:-(standard|zen|combat-breed|blaze-breed|aqua-breed))?$/;

const VARIANT_SUFFIXES = new Map([
  ['combat-breed', 'variedad combatiente'],
  ['blaze-breed', 'variedad ardiente'],
  ['aqua-breed', 'variedad acuática'],
  ['zen', 'modo Daruma'],
]);

const NAMED_TRIGGERS = new Map<string, (name: string) => string>([
  [
    'held-item',
    (name) => `Llevar equipado: ${knownItemName(name) ?? titleName(name)}`,
  ],
  ['ability', (name) => `Habilidad: ${titleName(name)}`],
  ['move', (name) => `Conocer el movimiento: ${titleName(name)}`],
]);

/**
 * Base form first, then mega, Gigamax and regional varieties in API order.
 * Empty when the species has none of those alternate forms.
 */
export function listForms(species: PokemonSpecies): FormOption[] {
  const entries: Array<FormOption & { slug: string }> = [];

  for (const { isDefault, pokemon } of species.varieties) {
    if (entries.some((entry) => entry.id === pokemon.id)) {
      continue;
    }
    const classified = isDefault
      ? ({ kind: 'base', label: 'Forma base' } as const)
      : classifyVariety(species.name, pokemon.name);
    if (classified) {
      entries.push({ id: pokemon.id, slug: pokemon.name, ...classified });
    }
  }

  if (entries.every((entry) => entry.kind === 'base')) {
    return [];
  }

  const ordered = [
    ...entries.filter((entry) => entry.kind === 'base'),
    ...entries.filter((entry) => entry.kind !== 'base'),
  ];
  return withUniqueLabels(ordered);
}

/** Whether a variety name falls in scope, known before the species is loaded. */
export function isAlternateForm(
  speciesName: string,
  varietyName: string,
): boolean {
  return classifyVariety(speciesName, varietyName) !== null;
}

export function describeTrigger({
  trigger,
  name,
  baseForm,
}: FormTrigger): string {
  const describe = NAMED_TRIGGERS.get(trigger);
  let text: string;
  if (trigger === 'gigantamax-factor') {
    text = 'Tener el factor Gigamax';
  } else if (describe && name) {
    text = describe(name);
  } else {
    text = `Condición especial: ${titleName(trigger)}`;
  }
  return baseForm ? `${text} (desde ${titleName(baseForm)})` : text;
}

export function describeTriggers(triggers: readonly FormTrigger[]): string[] {
  return [...new Set(triggers.map(describeTrigger))];
}

function classifyVariety(
  speciesName: string,
  varietyName: string,
): Classified | null {
  const prefix = `${speciesName}-`;
  return varietyName.startsWith(prefix)
    ? classify(varietyName.slice(prefix.length))
    : null;
}

function classify(rest: string): Classified | null {
  const mega = MEGA.exec(rest);
  if (mega) {
    const [, variant, letter] = mega;
    const label = letter ? `Mega ${letter.toUpperCase()}` : 'Mega';
    return {
      kind: 'mega',
      label: withVariant(label, variant && titleName(variant)),
    };
  }

  const gmax = GMAX.exec(rest);
  if (gmax) {
    const variant = gmax[1];
    return {
      kind: 'gmax',
      label: withVariant('Gigamax', variant && titleName(variant)),
    };
  }

  const regional = REGIONAL.exec(rest);
  if (regional) {
    const [, region, variant] = regional;
    return {
      kind: 'regional',
      label: withVariant(
        `Forma de ${capitalize(region)}`,
        VARIANT_SUFFIXES.get(variant),
      ),
    };
  }
  return null;
}

function withVariant(label: string, variant: string | undefined): string {
  return variant ? `${label} (${variant})` : label;
}

// "galar" and "galar-standard" would read the same; the later one falls back to its slug.
function withUniqueLabels(
  entries: Array<FormOption & { slug: string }>,
): FormOption[] {
  const used = new Set<string>();
  return entries.map(({ id, kind, label, slug }) => {
    let unique = used.has(label) ? titleName(slug) : label;
    if (used.has(unique)) {
      unique = `${unique} #${id}`;
    }
    used.add(unique);
    return { id, kind, label: unique };
  });
}
