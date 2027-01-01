import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, defer, throwError } from 'rxjs';
import { finalize, map, tap } from 'rxjs/operators';
import { Pokemon } from './pokemon.service';
import { TrainingService } from './training.service';
import { environment } from '../../environments/environment';
import { TeamPokemonItem } from '../shared/team-pokemon.types';
import { SerialQueue } from '../shared/serial-queue';

/** @deprecated Prefer TeamPokemonItem — kept for existing imports. */
export type TeamPokemon = TeamPokemonItem;

type Abilities = Map<number | undefined, string>;

function withAbility(member: TeamPokemonItem, ability: string): TeamPokemonItem {
  return { ...member, selected_ability: ability, selectedAbility: ability };
}

@Injectable({
  providedIn: 'root'
})
export class TeamService {
  private apiUrl = `${environment.apiUrl}/pokemon`;
  private teamSubject = new BehaviorSubject<TeamPokemonItem[]>([]);
  public team$ = this.teamSubject.asObservable();
  private readonly trainingService = inject(TrainingService);
  private readonly abilityQueue = new SerialQueue<number, string>((id, confirmed) =>
    this.setAbility(id, confirmed)
  );
  // One entry per GET in flight, holding the abilities confirmed since it started.
  private readonly loadsInFlight = new Set<Abilities>();

  constructor(private http: HttpClient) {}

  clearCache(): void {
    this.teamSubject.next([]);
  }

  loadTeam(): Observable<TeamPokemonItem[]> {
    return defer(() => {
      const confirmedDuringLoad: Abilities = new Map();
      this.loadsInFlight.add(confirmedDuringLoad);
      return this.http.get<TeamPokemonItem[]>(`${this.apiUrl}/team`).pipe(
        map((team) => this.reconcileAbilities(team, confirmedDuringLoad)),
        tap((team) => {
          this.teamSubject.next(team);
        }),
        finalize(() => this.loadsInFlight.delete(confirmedDuringLoad))
      );
    });
  }

  // The API may have served the GET before an overlapping PATCH. Busy members keep
  // showing their latest choice; their queue applies the confirmed value on drain.
  private reconcileAbilities(team: TeamPokemonItem[], confirmedDuringLoad: Abilities): TeamPokemonItem[] {
    const newer: Abilities = new Map([...confirmedDuringLoad, ...this.abilityQueue.pendingRequests()]);
    return team.map((member) => {
      const ability = newer.get(member.id);
      return ability === undefined ? member : withAbility(member, ability);
    });
  }

  addToTeam(pokemon: Pokemon, selectedAbility: string, level: number = 50): Observable<TeamPokemonItem> {
    const official = pokemon.sprites?.other?.['official-artwork']?.front_default;
    // Persist artwork separately so GET /team can drive holo cards without re-hitting PokeAPI.
    const teamPokemon = {
      pokemon_id: pokemon.id,
      pokemon_name: pokemon.name,
      pokemon_sprite: pokemon.sprites.front_default || official,
      pokemon_artwork: official || null,
      pokemon_types: pokemon.types?.map((t) => t.type.name),
      selected_ability: selectedAbility,
      level,
      base_stats: {
        hp: pokemon.stats[0].base_stat,
        attack: pokemon.stats[1].base_stat,
        defense: pokemon.stats[2].base_stat,
        'special-attack': pokemon.stats[3].base_stat,
        'special-defense': pokemon.stats[4].base_stat,
        speed: pokemon.stats[5].base_stat
      }
    };

    return this.http.post<TeamPokemonItem>(`${this.apiUrl}/team`, teamPokemon).pipe(
      tap((newPokemon) => {
        const currentTeam = this.teamSubject.value;
        const enrichedPokemon: TeamPokemonItem = {
          ...newPokemon,
          pokemon,
          selectedAbility,
          selected_ability: selectedAbility,
          level
        };
        this.trainingService.discardSessionsFor(pokemon.id);
        this.teamSubject.next([...currentTeam, enrichedPokemon]);
      })
    );
  }

  removeFromTeam(teamPokemonId: number): Observable<unknown> {
    return this.http.delete(`${this.apiUrl}/team/${teamPokemonId}`).pipe(
      tap(() => {
        const removed = this.findMember(teamPokemonId);
        const updatedTeam = this.teamSubject.value.filter((p) => p.id !== teamPokemonId);
        // Saved teams loaded for training may repeat a Pokémon, which shares one session.
        if (removed && !updatedTeam.some((p) => p.pokemon_id === removed.pokemon_id)) {
          this.trainingService.discardSessionsFor(removed.pokemon_id);
        }
        this.teamSubject.next(updatedTeam);
      })
    );
  }

  clearTeam(): Observable<unknown> {
    return this.http.delete(`${this.apiUrl}/team/clear-all`).pipe(
      tap(() => {
        this.teamSubject.next([]);
      })
    );
  }

  updateAbility(teamPokemonId: number, ability: string): Observable<TeamPokemonItem> {
    return defer(() => {
      const member = this.findMember(teamPokemonId);
      if (!member) {
        return throwError(() => new Error(`No se encontró el Pokémon con ID: ${teamPokemonId}`));
      }

      // Only used when the queue is empty, where selected_ability is the saved value.
      // ngModel has already overwritten selectedAbility.
      const initial = member.selected_ability;
      this.setAbility(teamPokemonId, ability);

      return this.abilityQueue
        .enqueue(teamPokemonId, initial, ability, () => this.saveAbility(teamPokemonId, ability))
        .pipe(map((saved) => withAbility(this.findMember(teamPokemonId) ?? member, saved)));
    });
  }

  private saveAbility(id: number, ability: string): Observable<string> {
    return this.http
      .patch<TeamPokemonItem>(`${this.apiUrl}/team/${id}/ability`, { selected_ability: ability })
      .pipe(
        map((saved) => saved.selected_ability),
        tap((saved) => {
          for (const confirmedDuringLoad of this.loadsInFlight) {
            confirmedDuringLoad.set(id, saved);
          }
        })
      );
  }

  private findMember(id: number): TeamPokemonItem | undefined {
    return this.teamSubject.value.find((p) => p.id === id);
  }

  // Resolves the member on each call: it may have been reloaded or removed meanwhile.
  private setAbility(id: number, value: string): void {
    const current = this.findMember(id);
    // Each team$ emission makes the footer refetch favorites.
    if (!current || (current.selected_ability === value && current.selectedAbility === value)) {
      return;
    }
    this.teamSubject.next(
      this.teamSubject.value.map((p) => (p === current ? withAbility(current, value) : p))
    );
  }

  getCurrentTeam(): TeamPokemonItem[] {
    return this.teamSubject.value;
  }
}
