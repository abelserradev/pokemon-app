import {
  EvolutionChainNode,
  EvolutionDetail,
  ResourceRef,
} from '../models/pokeapi-extra.model';
import { capitalize, itemName, readableName } from './pokeapi-names';
import { typeLabel } from './pokemon-types';

export type EvolutionLine = 'base' | 'alola' | 'galar' | 'hisui' | 'paldea';

export interface EvolutionSubject {
  pokemonId: number;
  pokemonName: string;
  speciesId: number;
}

export interface EvolutionNode {
  speciesId: number;
  /** Null while a regional form still has to be resolved through `form`. */
  pokemonId: number | null;
  form: ResourceRef | null;
  name: string;
  condition: string | null;
  current: boolean;
  children: EvolutionNode[];
}

export type EvolutionResult =
  | { kind: 'tree'; root: EvolutionNode }
  | { kind: 'none' }
  | { kind: 'regional-only' };

// raticate-totem-alola ends like a regional form but is not part of that line.
const REGIONAL_FORM =
  /(?<!-totem)-(alola|galar|hisui|paldea)(?:-(?:standard|zen|combat-breed|blaze-breed|aqua-breed))?$/;
// Only this Basculin evolves into Basculegion, so it behaves as a Hisui line.
const WHITE_STRIPED = 'basculin-white-striped';
const FIRST_ALTERNATE_FORM_ID = 10001;
const NO_CONDITION = 'Condición no disponible';

export function regionalLine(
  formName: string | null | undefined,
): EvolutionLine {
  if (!formName) {
    return 'base';
  }
  if (formName === WHITE_STRIPED) {
    return 'hisui';
  }
  return (
    (REGIONAL_FORM.exec(formName)?.[1] as EvolutionLine | undefined) ?? 'base'
  );
}

export function buildEvolutionTree(
  chain: EvolutionChainNode,
  subject: EvolutionSubject,
): EvolutionResult {
  const { rootLine, path } = tracePath(chain, subject);
  const seen = new Set([chain.species.id]);

  const build = (
    node: EvolutionChainNode,
    line: EvolutionLine,
    form: ResourceRef | null,
    condition: string | null,
  ): EvolutionNode => {
    const children: EvolutionNode[] = [];
    let firstDetail: EvolutionDetail | undefined;
    for (const child of node.evolvesTo) {
      if (seen.has(child.species.id)) {
        continue;
      }
      const options = candidates(child);
      const detail = path.get(child) ?? chooseDetail(options, line);
      if (!detail && !(options.length === 0 && line === 'base')) {
        continue;
      }
      seen.add(child.species.id);
      firstDetail ??= detail;
      const childLine = detail ? targetLine(detail) : 'base';
      children.push(
        build(
          child,
          childLine,
          childLine === 'base' ? null : (detail?.evolved_pokemon_form ?? null),
          detail ? describeEvolution(detail) : NO_CONDITION,
        ),
      );
    }

    const current = node.species.id === subject.speciesId;
    if (line === 'base') {
      return {
        speciesId: node.species.id,
        pokemonId: node.species.id,
        form: null,
        name: capitalize(node.species.name),
        condition,
        current,
        children,
      };
    }

    // The root has no detail of its own: its form comes from the first child.
    const rootIsSubject = node === chain && current;
    const regional = form ?? firstDetail?.required_pokemon_form ?? null;
    const formName = rootIsSubject
      ? subject.pokemonName
      : (regional?.name ?? '');
    return {
      speciesId: node.species.id,
      pokemonId: formName === subject.pokemonName ? subject.pokemonId : null,
      form: regional,
      name: regionalName(node.species.name, formName, line),
      condition,
      current,
      children,
    };
  };

  const root = build(chain, rootLine, null, null);
  if (root.children.length) {
    return { kind: 'tree', root };
  }
  const onlyRegional =
    rootLine === 'base' &&
    chain.evolvesTo.some((child) =>
      candidates(child).some((detail) => sourceLine(detail) !== 'base'),
    );
  return { kind: onlyRegional ? 'regional-only' : 'none' };
}

/** /pokemon-form ids that must be fetched before the tree can be linked. */
export function pendingFormIds(node: EvolutionNode): number[] {
  const own = node.pokemonId === null && node.form ? [node.form.id] : [];
  return [...new Set([...own, ...node.children.flatMap(pendingFormIds)])];
}

export function resolveEvolutionIds(
  node: EvolutionNode,
  pokemonByForm: ReadonlyMap<number, number>,
): EvolutionNode {
  const pokemonId =
    node.pokemonId ?? (node.form && pokemonByForm.get(node.form.id));
  if (!pokemonId) {
    throw new Error(`Unresolved form for species ${node.speciesId}`);
  }
  return {
    ...node,
    pokemonId,
    children: node.children.map((child) =>
      resolveEvolutionIds(child, pokemonByForm),
    ),
  };
}

function tracePath(
  chain: EvolutionChainNode,
  subject: EvolutionSubject,
): { rootLine: EvolutionLine; path: Map<EvolutionChainNode, EvolutionDetail> } {
  const fallback = { rootLine: 'base' as const, path: new Map() };
  const ancestry = findAncestry(chain, subject.speciesId);
  if (!ancestry) {
    return fallback;
  }

  const path = new Map<EvolutionChainNode, EvolutionDetail>();
  let need = regionalLine(subject.pokemonName);
  for (const node of ancestry.slice(1).reverse()) {
    const options = candidates(node);
    if (options.length === 0 && need === 'base') {
      continue;
    }
    // Perrserker, Cursola and Mr. Rime only descend from a regional form.
    const detail =
      options.find((option) => targetLine(option) === need) ??
      (need === 'base' ? options[0] : undefined);
    if (!detail) {
      return fallback;
    }
    path.set(node, detail);
    need = sourceLine(detail);
  }
  return { rootLine: need, path };
}

function findAncestry(
  node: EvolutionChainNode,
  speciesId: number,
): EvolutionChainNode[] | null {
  if (node.species.id === speciesId) {
    return [node];
  }
  for (const child of node.evolvesTo) {
    const below = findAncestry(child, speciesId);
    if (below) {
      return [node, ...below];
    }
  }
  return null;
}

function chooseDetail(
  options: EvolutionDetail[],
  line: EvolutionLine,
): EvolutionDetail | undefined {
  const from = options.filter((option) => sourceLine(option) === line);
  return (
    from.find((option) => targetLine(option) === line) ??
    (line === 'base'
      ? undefined
      : from.find((option) => targetLine(option) === 'base'))
  );
}

// Several defaults may coexist (Lycanroc, Alcremie); the main form wins.
function candidates({ details }: EvolutionChainNode): EvolutionDetail[] {
  const defaults = details.filter((detail) => detail.is_default === true);
  const options = defaults.length ? defaults : details;
  const rank = (detail: EvolutionDetail): number =>
    (detail.evolved_pokemon_form?.id ?? 0) < FIRST_ALTERNATE_FORM_ID ? 0 : 1;
  return [...options].sort((a, b) => rank(a) - rank(b));
}

const sourceLine = (detail: EvolutionDetail): EvolutionLine =>
  regionalLine(detail.required_pokemon_form?.name);
const targetLine = (detail: EvolutionDetail): EvolutionLine =>
  regionalLine(detail.evolved_pokemon_form?.name);

function regionalName(
  species: string,
  formName: string,
  line: EvolutionLine,
): string {
  return formName === WHITE_STRIPED
    ? 'Basculin raya blanca'
    : `${capitalize(species)} de ${capitalize(line)}`;
}

const amount = (
  value: number | null | undefined,
  text: string,
  missing: string,
): string => (value ? text.replace('{n}', String(value)) : missing);

const moveUses =
  (suffix = '') =>
  ({ used_move, min_move_count }: EvolutionDetail): string => {
    const move = used_move ? readableName(used_move) : 'un movimiento';
    const times = min_move_count ? ` ${min_move_count} veces` : '';
    return `Usar ${move}${times}${suffix}`;
  };

type TriggerText = string | ((detail: EvolutionDetail) => string);

const TRIGGERS = new Map<string, TriggerText>([
  ['level-up', (d) => amount(d.min_level, 'Nivel {n}', 'Subir de nivel')],
  [
    'in-battle-level-up',
    (d) =>
      amount(d.min_level, 'Nivel {n} en combate', 'Subir de nivel en combate'),
  ],
  ['trade', 'Intercambio'],
  ['use-item', (d) => `Usar ${d.item ? itemName(d.item) : 'un objeto'}`],
  ['shed', 'Espacio libre en el equipo y una Poké Ball'],
  ['spin', 'Girar'],
  ['three-critical-hits', 'Asestar 3 golpes críticos en un combate'],
  [
    'take-damage',
    (d) => amount(d.min_damage_taken, 'Recibir {n} de daño', 'Recibir daño'),
  ],
  [
    'recoil-damage',
    (d) =>
      amount(
        d.min_damage_taken,
        'Recibir {n} de daño de retroceso',
        'Recibir daño de retroceso',
      ),
  ],
  ['use-move', moveUses()],
  ['agile-style-move', moveUses(' en estilo rápido')],
  ['strong-style-move', moveUses(' en estilo fuerte')],
  ['three-defeated-bisharp', 'Derrotar a 3 Bisharp'],
  ['gimmighoul-coins', 'Reunir 999 monedas de Gimmighoul'],
  ['meltan-candies', 'Reunir 400 caramelos de Meltan'],
  ['tower-of-darkness', 'Torre de las Sombras'],
  ['tower-of-waters', 'Torre de las Aguas'],
]);
const LEVEL_TRIGGERS = new Set(['level-up', 'in-battle-level-up']);

const TIMES = new Map([
  ['day', 'de día'],
  ['night', 'de noche'],
  ['dusk', 'al atardecer'],
  ['full-moon', 'con luna llena'],
]);
const GENDERS = new Map([
  [1, 'solo hembra'],
  [2, 'solo macho'],
]);
const STAT_COMPARISONS = new Map([
  [1, 'Ataque mayor que Defensa'],
  [0, 'Ataque igual a Defensa'],
  [-1, 'Ataque menor que Defensa'],
]);

export function describeEvolution(detail: EvolutionDetail): string {
  const { trigger } = detail;
  const parts: Array<string | null | undefined | false> = [];

  if (trigger) {
    const text = TRIGGERS.get(trigger) ?? 'Condición especial';
    parts.push(typeof text === 'string' ? text : text(detail));
  }

  const named = (
    slug: string | null | undefined,
    wrap: (name: string) => string,
    format = readableName,
  ) => (slug ? wrap(format(slug)) : null);

  parts.push(
    !!detail.min_level &&
      !LEVEL_TRIGGERS.has(trigger ?? '') &&
      `nivel ${detail.min_level}`,
    named(detail.held_item, (x) => `llevando ${x}`, itemName),
    !!detail.min_happiness && 'amistad alta',
    !!detail.min_affection && 'afecto alto',
    !!detail.min_beauty && 'belleza alta',
    named(detail.known_move, (x) => `conociendo ${x}`),
    named(
      detail.known_move_type,
      (x) => `conociendo un movimiento de tipo ${x}`,
      typeLabel,
    ),
    TIMES.get(detail.time_of_day ?? ''),
    GENDERS.get(detail.gender ?? -1),
    detail.relative_physical_stats != null &&
      STAT_COMPARISONS.get(detail.relative_physical_stats),
    named(detail.location, (x) => `en ${x}`),
    named(detail.region, (x) => `en ${x}`),
    named(detail.party_species, (x) => `con ${x} en el equipo`),
    named(
      detail.party_type,
      (x) => `con un Pokémon de tipo ${x} en el equipo`,
      typeLabel,
    ),
    named(detail.trade_species, (x) => `por ${x}`),
    detail.needs_overworld_rain && 'con lluvia',
    detail.turn_upside_down && 'con la consola boca abajo',
    detail.needs_multiplayer && 'en multijugador',
    detail.near_special_rock && 'cerca de una roca especial',
    !!detail.min_steps && `tras ${detail.min_steps} pasos`,
  );

  const present = parts.filter((part): part is string => !!part);
  return present.length ? present.join(', ') : NO_CONDITION;
}
