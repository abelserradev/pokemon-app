import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  Observable,
  catchError,
  map,
  shareReplay,
  tap,
  throwError,
  timeout,
} from 'rxjs';
import { isKnownType } from '../shared/pokemon-types';

const POKEAPI_BASE = 'https://pokeapi.co/api/v2';
export const TYPE_REQUEST_TIMEOUT_MS = 15000;

export interface DamageFrom {
  double: string[];
  half: string[];
  none: string[];
}

export interface PokemonTypeData {
  slug: string;
  /** Unique ids in ascending order, alternate forms included. */
  pokemonIds: number[];
  hasDamageRelations: boolean;
  damageFrom: DamageFrom;
}

interface NamedResource {
  name?: string;
  url?: string;
}

interface TypeResponse {
  pokemon?: Array<{ pokemon?: NamedResource } | null>;
  damage_relations?: {
    double_damage_from?: NamedResource[];
    half_damage_from?: NamedResource[];
    no_damage_from?: NamedResource[];
  } | null;
}

/** Caches each /type resource for the session; PokeAPI asks for fair use. */
@Injectable({ providedIn: 'root' })
export class PokemonTypeService {
  private readonly http = inject(HttpClient);
  private readonly cache = new Map<string, Observable<PokemonTypeData>>();

  getType(slug: string): Observable<PokemonTypeData> {
    // Only the known slugs may become part of the URL.
    if (!isKnownType(slug)) {
      return throwError(() => new Error(`Unknown Pokémon type: ${slug}`));
    }

    const cached = this.cache.get(slug);
    if (cached) {
      return cached;
    }

    const request$ = this.http
      .get<TypeResponse | null>(`${POKEAPI_BASE}/type/${slug}`)
      .pipe(
        // The shared request outlives its subscribers, so a hung one needs a limit.
        timeout(TYPE_REQUEST_TIMEOUT_MS),
        map((response) => toTypeData(slug, response)),
        // Missing relations are an error for matchups, so a retry must refetch.
        tap((data) => {
          if (!data.hasDamageRelations) {
            this.cache.delete(slug);
          }
        }),
        // Evicting upstream of shareReplay also works when nobody is listening anymore.
        catchError((err: unknown) => {
          this.cache.delete(slug);
          return throwError(() => err);
        }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    this.cache.set(slug, request$);
    return request$;
  }
}

function toTypeData(
  slug: string,
  response: TypeResponse | null,
): PokemonTypeData {
  if (!Array.isArray(response?.pokemon)) {
    throw new Error(`Malformed response for type ${slug}`);
  }

  const ids = new Set<number>();
  for (const entry of response.pokemon) {
    const id = idFromUrl(entry?.pokemon?.url);
    if (id !== null) {
      ids.add(id);
    }
  }

  const relations = response.damage_relations;
  const hasDamageRelations =
    Array.isArray(relations?.double_damage_from) &&
    Array.isArray(relations?.half_damage_from) &&
    Array.isArray(relations?.no_damage_from);

  return {
    slug,
    pokemonIds: [...ids].sort((a, b) => a - b),
    hasDamageRelations,
    damageFrom: hasDamageRelations
      ? {
          double: namesOf(relations?.double_damage_from),
          half: namesOf(relations?.half_damage_from),
          none: namesOf(relations?.no_damage_from),
        }
      : { double: [], half: [], none: [] },
  };
}

function idFromUrl(url: unknown): number | null {
  if (typeof url !== 'string') {
    return null;
  }
  const match = /\/(\d+)\/?$/.exec(url);
  const id = match ? Number(match[1]) : 0;
  return id > 0 ? id : null;
}

function namesOf(resources: NamedResource[] | undefined): string[] {
  return (resources ?? [])
    .map((resource) => resource?.name)
    .filter((name): name is string => typeof name === 'string' && name !== '');
}
