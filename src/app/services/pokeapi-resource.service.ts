import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  Observable,
  catchError,
  map,
  shareReplay,
  throwError,
  timeout,
} from 'rxjs';
import {
  EvolutionChain,
  EvolutionChainNode,
  EvolutionDetail,
  FormTrigger,
  PokemonForm,
  PokemonSpecies,
  ResourceRef,
} from '../models/pokeapi-extra.model';

const POKEAPI_BASE = 'https://pokeapi.co/api/v2';
export const RESOURCE_REQUEST_TIMEOUT_MS = 15000;
// Real chains have three stages; the cap only guards against absurd payloads.
const MAX_CHAIN_DEPTH = 8;

type Resource = 'pokemon-species' | 'evolution-chain' | 'pokemon-form';
type Json = Record<string, unknown>;

const NAME_FIELDS = [
  'trigger',
  'item',
  'held_item',
  'known_move',
  'known_move_type',
  'used_move',
  'location',
  'region',
  'party_species',
  'party_type',
  'trade_species',
] as const;
const NUMBER_FIELDS = [
  'min_level',
  'min_happiness',
  'min_beauty',
  'min_affection',
  'min_move_count',
  'min_steps',
  'min_damage_taken',
  'gender',
  'relative_physical_stats',
] as const;
const FLAG_FIELDS = [
  'is_default',
  'near_special_rock',
  'needs_multiplayer',
  'needs_overworld_rain',
  'turn_upside_down',
] as const;

/** Session cache of the PokeAPI resources behind the detail blocks. */
@Injectable({ providedIn: 'root' })
export class PokeapiResourceService {
  private readonly http = inject(HttpClient);
  private readonly cache = new Map<string, Observable<unknown>>();

  getSpecies(id: number): Observable<PokemonSpecies> {
    return this.get('pokemon-species', id, toSpecies);
  }

  getEvolutionChain(id: number): Observable<EvolutionChain> {
    return this.get('evolution-chain', id, toChain);
  }

  getForm(id: number): Observable<PokemonForm> {
    return this.get('pokemon-form', id, toForm);
  }

  private get<T>(
    resource: Resource,
    id: number,
    parse: (body: Json, id: number) => T,
  ): Observable<T> {
    if (!isId(id)) {
      return throwError(() => new Error(`Invalid ${resource} id: ${id}`));
    }
    const key = `${resource}/${id}`;
    const cached = this.cache.get(key);
    if (cached) {
      return cached as Observable<T>;
    }

    const request$ = this.http.get<unknown>(`${POKEAPI_BASE}/${key}`).pipe(
      // The shared request outlives its subscribers, so a hung one needs a limit.
      timeout(RESOURCE_REQUEST_TIMEOUT_MS),
      map((body) => {
        const json = asJson(body);
        if (!json) {
          throw malformed(key);
        }
        return parse(json, id);
      }),
      // Evicting upstream of shareReplay also works when nobody is listening anymore.
      catchError((err: unknown) => {
        this.cache.delete(key);
        return throwError(() => err);
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    this.cache.set(key, request$);
    return request$;
  }
}

/** Only the trailing id is trusted; request URLs are always rebuilt on PokeAPI. */
export function resourceId(url: unknown): number | null {
  const match = typeof url === 'string' ? /\/(\d+)\/?$/.exec(url) : null;
  const id = match ? Number(match[1]) : 0;
  return isId(id) ? id : null;
}

function isId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function asJson(value: unknown): Json | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Json)
    : null;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function malformed(what: string): Error {
  return new Error(`Malformed response for ${what}`);
}

function toRef(value: unknown, what: string): ResourceRef {
  const json = asJson(value);
  const id = resourceId(json?.['url']);
  const name = text(json?.['name']);
  if (id === null || name === null) {
    throw malformed(what);
  }
  return { id, name };
}

function list(value: unknown, what: string): unknown[] {
  if (!Array.isArray(value)) {
    throw malformed(what);
  }
  return value;
}

function toSpecies(body: Json, id: number): PokemonSpecies {
  const what = `pokemon-species/${id}`;
  const name = text(body['name']);
  if (!name) {
    throw malformed(what);
  }
  const chain = body['evolution_chain'];
  const evolutionChainId =
    chain == null ? null : resourceId(asJson(chain)?.['url']);
  if (chain != null && evolutionChainId === null) {
    throw malformed(what);
  }
  return {
    id,
    name,
    evolutionChainId,
    varieties: list(body['varieties'], what).map((entry) => {
      const variety = asJson(entry);
      return {
        isDefault: variety?.['is_default'] === true,
        pokemon: toRef(variety?.['pokemon'], what),
      };
    }),
  };
}

function toChain(body: Json, id: number): EvolutionChain {
  return { id, chain: toNode(body['chain'], `evolution-chain/${id}`, 0) };
}

function toNode(
  value: unknown,
  what: string,
  depth: number,
): EvolutionChainNode {
  const node = asJson(value);
  if (!node || depth > MAX_CHAIN_DEPTH) {
    throw malformed(what);
  }
  return {
    species: toRef(node['species'], what),
    details: list(node['evolution_details'], what).map((entry) => {
      const detail = asJson(entry);
      if (!detail) {
        throw malformed(what);
      }
      return toDetail(detail, what);
    }),
    evolvesTo: list(node['evolves_to'], what).map((child) =>
      toNode(child, what, depth + 1),
    ),
  };
}

// Absent fields are left out: cosmetic species repeat dozens of mostly empty details.
function toDetail(raw: Json, what: string): EvolutionDetail {
  const detail: EvolutionDetail = {};
  for (const field of NAME_FIELDS) {
    const name = text(asJson(raw[field])?.['name']);
    if (name) {
      detail[field] = name;
    }
  }
  for (const field of NUMBER_FIELDS) {
    const value = raw[field];
    if (typeof value === 'number' && Number.isFinite(value)) {
      detail[field] = value;
    }
  }
  for (const field of FLAG_FIELDS) {
    if (raw[field] === true) {
      detail[field] = true;
    }
  }
  const time = text(raw['time_of_day']);
  if (time) {
    detail.time_of_day = time;
  }
  for (const field of [
    'required_pokemon_form',
    'evolved_pokemon_form',
  ] as const) {
    if (raw[field] != null) {
      detail[field] = toRef(raw[field], what);
    }
  }
  return detail;
}

function toForm(body: Json, id: number): PokemonForm {
  const what = `pokemon-form/${id}`;
  const name = text(body['name']);
  if (!name) {
    throw malformed(what);
  }
  // trigger_conditions is a recent PokeAPI field; older payloads simply lack it.
  const conditions =
    body['trigger_conditions'] == null
      ? []
      : list(body['trigger_conditions'], what);
  return {
    id,
    name,
    pokemon: toRef(body['pokemon'], what),
    triggers: conditions.flatMap((entry): FormTrigger[] => {
      const condition = asJson(entry);
      const trigger = text(condition?.['trigger']);
      if (!trigger) {
        return [];
      }
      const parsed: FormTrigger = { trigger };
      const target = text(condition?.['name']);
      const baseForm = text(asJson(condition?.['base_form'])?.['name']);
      if (target) {
        parsed.name = target;
      }
      if (baseForm) {
        parsed.baseForm = baseForm;
      }
      return [parsed];
    }),
  };
}
