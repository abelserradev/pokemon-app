import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, shareReplay, tap } from 'rxjs';
import { PokemonCacheService } from './pokemon-cache.service';
import {
  Pokemon,
  PokemonListResponse,
  PokemonSuggestion
} from '../models/pokemon.model';
import { suggestPokemon } from '../shared/pokemon-search';

export type { Pokemon, PokemonListResponse, PokemonSuggestion } from '../models/pokemon.model';

@Injectable({
  providedIn: 'root'
})
export class PokemonService {
  private baseUrl = 'https://pokeapi.co/api/v2';
  private cache = new Map<number, Observable<Pokemon>>();
  private catalogLoadStarted = false;

  constructor(
    private http: HttpClient,
    private pokemonCache: PokemonCacheService
  ) {
    void this.bootstrapCatalog();
  }

  /**
   * Prefer durable catalog when PokeAPI `count` is unchanged; only pull the
   * full name list when the catalog is missing or new species appeared.
   */
  private async bootstrapCatalog(): Promise<void> {
    if (this.catalogLoadStarted) {
      return;
    }
    this.catalogLoadStarted = true;

    await this.pokemonCache.ensureFreshness();
    const cachedNames = this.pokemonCache.getCatalogNames();
    if (cachedNames.length > 0) {
      return;
    }

    this.loadAllPokemonNames();
  }

  private loadAllPokemonNames(): void {
    const knownCount = this.pokemonCache.getKnownApiCount();
    const limit = knownCount && knownCount > 0 ? knownCount : 1025;

    this.http.get<PokemonListResponse>(`${this.baseUrl}/pokemon?limit=${limit}`).subscribe({
      next: (response) => {
        // WHY: PokeAPI list order is not the resource id. Forms such as
        // venusaur-mega live at /pokemon/10033/, so the visible # must come
        // from the URL, not from index+1.
        const names = response.results
          .map((pokemon) => ({
            name: pokemon.name,
            id: this.pokemonIdFromCatalogUrl(pokemon.url)
          }))
          .filter((entry): entry is { name: string; id: number } => entry.id !== null);
        this.pokemonCache.setCatalogNames(names);
      },
      error: () => {
        // Search stays empty until a later successful refresh.
      }
    });
  }

  getPokemonById(id: number): Observable<Pokemon> {
    if (this.cache.has(id)) {
      return this.cache.get(id)!;
    }

    const durable = this.pokemonCache.getDetail(id);
    if (durable) {
      const cached$ = of(durable).pipe(shareReplay(1));
      this.cache.set(id, cached$);
      return cached$;
    }

    const request = this.http.get<Pokemon>(`${this.baseUrl}/pokemon/${id}`).pipe(
      tap((pokemon) => this.pokemonCache.setDetail(pokemon)),
      shareReplay(1)
    );
    this.cache.set(id, request);
    return request;
  }

  /**
   * Forgets an in-memory request so the next getPokemonById starts a new one.
   * Callers that gave up on a hung request use it; whoever is still subscribed
   * keeps waiting, and a newer entry or the durable cache is left alone.
   */
  evictPokemonRequest(id: number, request: Observable<Pokemon>): void {
    if (this.cache.get(id) === request) {
      this.cache.delete(id);
    }
  }

  getPokemonByName(name: string): Observable<Pokemon> {
    const durable = this.pokemonCache.getDetailByName(name);
    if (durable) {
      if (!this.cache.has(durable.id)) {
        this.cache.set(durable.id, of(durable).pipe(shareReplay(1)));
      }
      return of(durable);
    }

    return this.http.get<Pokemon>(`${this.baseUrl}/pokemon/${name}`).pipe(
      tap((pokemon) => {
        this.pokemonCache.setDetail(pokemon);
        this.cache.set(pokemon.id, of(pokemon).pipe(shareReplay(1)));
      })
    );
  }

  clearCache(): void {
    this.cache.clear();
    this.pokemonCache.clearCache();
    this.catalogLoadStarted = false;
  }

  /** Last path segment of a PokeAPI pokemon URL is the real resource id. */
  private pokemonIdFromCatalogUrl(url: string): number | null {
    const lastSegment = url.split('/').filter((part) => part.length > 0).pop();
    if (!lastSegment) {
      return null;
    }
    const id = Number(lastSegment);
    return Number.isInteger(id) && id > 0 ? id : null;
  }

  searchPokemon(query: string, limit: number = 10): PokemonSuggestion[] {
    return suggestPokemon(query, this.pokemonCache.getCatalogNames(), limit);
  }
}
