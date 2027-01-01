import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, EMPTY, Observable, defer } from 'rxjs';
import { tap, catchError } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { spriteOrDefault } from '../shared/pokemon-sprite';
import { Auth } from './auth';

export interface SmartFavorite {
  pokemon_id: number;
  pokemon_name: string;
  pokemon_sprite: string;
  pokemon_types: string[];
  relevance_score: number;
  source: 'search_history' | 'global_popular' | 'team_usage';
  // Alias para compatibilidad con templates
  sprite?: string;
  name?: string;
}

export interface SearchHistoryItem {
  id: number;
  user_id: number;
  pokemon_id: number;
  pokemon_name: string;
  pokemon_sprite: string;
  pokemon_types: string[];
  search_count: number;
  last_searched: string;
  created_at: string;
}

@Injectable({
  providedIn: 'root'
})
export class FavoritesService {
  private readonly auth = inject(Auth);
  private apiUrl = `${environment.apiUrl}/pokemon`;
  private favoritesSubject = new BehaviorSubject<SmartFavorite[]>([]);
  public favorites$ = this.favoritesSubject.asObservable();

  constructor(private http: HttpClient) {}

  /**
   * Cargar favoritos inteligentes (nuevo sistema)
   */
  loadSmartFavorites(limit: number = 5): Observable<SmartFavorite[]> {
    return this.http.get<SmartFavorite[]>(`${this.apiUrl}/favorites/smart?limit=${limit}`).pipe(
      tap(favorites => {
        // Transformar para compatibilidad con templates existentes
        const transformedFavorites = favorites.map(f => ({
          ...f,
          sprite: spriteOrDefault(f.pokemon_id, f.pokemon_sprite),
          name: f.pokemon_name
        }));
        this.favoritesSubject.next(transformedFavorites);
      }),
      catchError(error => {
        this.favoritesSubject.next([]);
        throw error;
      })
    );
  }

  /**
   * Registrar búsqueda/interacción con un Pokémon
   */
  trackPokemonSearch(data: {
    pokemon_id: number;
    pokemon_name: string;
    pokemon_sprite?: string;
    pokemon_types?: string[];
  }): Observable<SearchHistoryItem> {
    const request = this.http.post<SearchHistoryItem>(`${this.apiUrl}/search/track`, data).pipe(
      tap(() => {
        // Recargar favoritos después de registrar búsqueda
        this.loadSmartFavorites(5).subscribe();
      })
    );
    // /pokemon es pública y sin sesión la API respondería 401.
    return defer(() => (this.auth.isAuthenticated() ? request : EMPTY));
  }

  /**
   * Obtener historial de búsquedas
   */
  getSearchHistory(limit: number = 10): Observable<SearchHistoryItem[]> {
    return this.http.get<SearchHistoryItem[]>(`${this.apiUrl}/search/history?limit=${limit}`);
  }

  /**
   * Obtener favoritos actuales del BehaviorSubject
   */
  getTopFavorites(limit: number = 5): SmartFavorite[] {
    return this.favoritesSubject.value.slice(0, limit);
  }

  /**
   * Limpiar favoritos (para logout)
   */
  clearFavorites(): void {
    this.favoritesSubject.next([]);
  }

  /**
   * LEGACY: Mantener para compatibilidad si es necesario
   */
  loadFavorites(limit: number = 5): Observable<SmartFavorite[]> {
    return this.loadSmartFavorites(limit);
  }
}
