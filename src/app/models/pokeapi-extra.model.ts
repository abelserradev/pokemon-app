/** A PokeAPI reference reduced to its name and the id taken from its URL. */
export interface ResourceRef {
  id: number;
  name: string;
}

export interface SpeciesVariety {
  isDefault: boolean;
  pokemon: ResourceRef;
}

export interface PokemonSpecies {
  id: number;
  name: string;
  evolutionChainId: number | null;
  varieties: SpeciesVariety[];
}

/**
 * Subset of an evolution detail that drives the tree and its wording.
 * Field names follow PokeAPI; named references are reduced to their slug.
 */
export interface EvolutionDetail {
  is_default?: boolean;
  trigger?: string | null;
  item?: string | null;
  held_item?: string | null;
  known_move?: string | null;
  known_move_type?: string | null;
  used_move?: string | null;
  location?: string | null;
  region?: string | null;
  party_species?: string | null;
  party_type?: string | null;
  trade_species?: string | null;
  /** Both form references point at /pokemon-form, whose ids differ from /pokemon. */
  required_pokemon_form?: ResourceRef | null;
  evolved_pokemon_form?: ResourceRef | null;
  min_level?: number | null;
  min_happiness?: number | null;
  min_beauty?: number | null;
  min_affection?: number | null;
  min_move_count?: number | null;
  min_steps?: number | null;
  min_damage_taken?: number | null;
  gender?: number | null;
  relative_physical_stats?: number | null;
  time_of_day?: string;
  near_special_rock?: boolean;
  needs_multiplayer?: boolean;
  needs_overworld_rain?: boolean;
  turn_upside_down?: boolean;
}

export interface EvolutionChainNode {
  species: ResourceRef;
  details: EvolutionDetail[];
  evolvesTo: EvolutionChainNode[];
}

export interface EvolutionChain {
  id: number;
  chain: EvolutionChainNode;
}

export interface FormTrigger {
  trigger: string;
  name?: string;
  baseForm?: string;
}

export interface PokemonForm {
  id: number;
  name: string;
  pokemon: ResourceRef;
  triggers: FormTrigger[];
}

export type BlockState<T> =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'empty'; message?: string }
  | { status: 'ready'; data: T };
