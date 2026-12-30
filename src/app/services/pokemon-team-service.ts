import { Injectable, NgZone, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { BehaviorSubject, MonoTypeOperatorFunction, Observable, Subscription, TimeoutError, defer, of, throwError } from 'rxjs';
import { tap, catchError, map, switchMap } from 'rxjs/operators';
import { PokemonTeam, PokemonTeamCreate, PokemonTeamUpdate, PokemonTeamMemberCreate } from '../shared/interfaces';
import { TeamPokemonItem } from '../shared/team-pokemon.types';
import { LoadoutPatch, LoadoutUnconfirmedError, TeamChangedError, TeamMemberPayload, TeamMemberTarget, buildLoadoutUpdate, hasLoadout, sanitizeLoadoutPatch } from '../shared/team-member-payload';

// El modal queda bloqueado durante el guardado, así que no puede esperar indefinidamente.
export const TEAM_READ_TIMEOUT_MS = 15000;
export const TEAM_WRITE_TIMEOUT_MS = 30000;

// En estos casos el servidor pudo haber aplicado el PUT aunque no llegara respuesta.
function isUncertainOutcome(error: unknown): boolean {
  if (error instanceof TimeoutError) return true;
  return error instanceof HttpErrorResponse && [0, 502, 503, 504].includes(error.status);
}
import { environment } from '../../environments/environment';

interface LoadForTrainingResponse {
  message: string;
  team_loaded: PokemonTeam | Record<string, unknown>;
  sessions_created: Array<Record<string, unknown>>;
}

@Injectable({
  providedIn: 'root'
})
export class PokemonTeamsService {
  private apiUrl = `${environment.apiUrl}/pokemon`;
  
  private teamsSubject = new BehaviorSubject<PokemonTeam[]>([]);
  public teams$ = this.teamsSubject.asObservable();
  
  private selectedTeamForTrainingSubject = new BehaviorSubject<PokemonTeam | null>(null);
  public selectedTeamForTraining$ = this.selectedTeamForTrainingSubject.asObservable();

  public get currentTeams(): PokemonTeam[] {
    return this.teamsSubject.value;
  }

  private zone = inject(NgZone);
  private writeQueues = new Map<number, Array<() => void>>();
  private unsyncedTeams = new Set<number>();

  constructor(private http: HttpClient) {}

  /** Hay una escritura en curso o en cola para este equipo. */
  isTeamWriting(teamId: number): boolean {
    return this.writeQueues.has(teamId);
  }

  /** Se desconoce el resultado de un PUT: los ids locales pueden no ser válidos. */
  needsResync(teamId: number): boolean {
    return this.unsyncedTeams.has(teamId);
  }

  resyncTeam(teamId: number): Observable<PokemonTeam> {
    return this.enqueueWrite(teamId, () => this.readTeam(teamId).pipe(
      tap(team => {
        this.replaceCachedTeam(teamId, team);
        this.unsyncedTeams.delete(teamId);
      })
    ));
  }

  // Una escritura por equipo a la vez: un PATCH entre el GET y el PUT se perdería.
  // Si la cola está libre arranca de forma síncrona.
  private enqueueWrite<T>(teamId: number, write: () => Observable<T>): Observable<T> {
    return new Observable<T>(subscriber => {
      let queue = this.writeQueues.get(teamId);
      let started = false;
      let released = false;
      let inner: Subscription | undefined;
      const release = () => {
        if (released || !queue) return;
        released = true;
        if (!started) {
          queue.splice(queue.indexOf(start), 1);
          return;
        }
        const next = queue.shift();
        if (next) {
          next();
        } else {
          this.writeQueues.delete(teamId);
        }
      };
      const start = () => {
        started = true;
        inner = defer(write).subscribe({
          next: value => {
            release();
            subscriber.next(value);
          },
          error: error => {
            release();
            subscriber.error(error);
          },
          complete: () => {
            release();
            subscriber.complete();
          }
        });
      };

      subscriber.add(() => {
        inner?.unsubscribe();
        release();
      });
      if (queue) {
        queue.push(start);
      } else {
        queue = [];
        this.writeQueues.set(teamId, queue);
        start();
      }
    });
  }

  // El temporizador corre fuera de la zona: no necesita detección de cambios hasta vencer.
  private withTimeout<T>(ms: number): MonoTypeOperatorFunction<T> {
    return source => new Observable<T>(subscriber => {
      const handle = this.zone.runOutsideAngular(() =>
        setTimeout(() => this.zone.run(() => subscriber.error(new TimeoutError())), ms)
      );
      subscriber.add(() => clearTimeout(handle));
      subscriber.add(source.subscribe(subscriber));
    });
  }

  private readTeam(teamId: number): Observable<PokemonTeam> {
    return this.getTeamById(teamId).pipe(
      this.withTimeout(TEAM_READ_TIMEOUT_MS),
      map(team => {
        if (!team || !Array.isArray(team.team_members) || team.id !== teamId) {
          throw new Error('Unexpected team response');
        }
        return team;
      })
    );
  }

  // Cargar todos los equipos del usuario
  loadTeams(): Observable<PokemonTeam[]> {
    return this.http.get<PokemonTeam[]>(`${this.apiUrl}/teams`).pipe(
      tap(teams => {
        this.teamsSubject.next(teams);
      })
    );
  }

  // Crear equipo desde el equipo actual del componente team
  createTeamFromCurrentTeam(teamPokemon: TeamPokemonItem[]): Observable<PokemonTeam> {
    const teamName = this.generateTeamName();
    
    // Mapear los Pokémon del equipo actual al formato del backend
    const teamMembers: PokemonTeamMemberCreate[] = teamPokemon.map((p, index) => ({
      pokemon_id: p.pokemon_id,
      pokemon_name: p.pokemon?.name || p.pokemon_name || 'unknown',
      pokemon_sprite: p.pokemon?.sprites?.front_default || p.pokemon_sprite || undefined,
      pokemon_types: p.pokemon?.types?.map((t) => t.type.name) ?? p.pokemon_types ?? undefined,
      selected_ability: p.selected_ability,
      position: index + 1,
      level: p.level || 50,
      evs: p.evs ? {
        hp: p.evs.hp || 0,
        attack: p.evs.attack || 0,
        defense: p.evs.defense || 0,
        'special-attack': p.evs.specialAttack || 0,
        'special-defense': p.evs.specialDefense || 0,
        speed: p.evs.speed || 0
      } : undefined,
      nickname: undefined,
      move_1: undefined,
      move_2: undefined,
      move_3: undefined,
      move_4: undefined,
      held_item: undefined,
      nature: undefined,
      ivs: undefined
    }));

    const teamData: PokemonTeamCreate = {
      team_name: teamName,
      description: `Equipo creado el ${new Date().toLocaleDateString()}`,
      is_favorite: false,
      team_members: teamMembers
    };

    return this.http.post<PokemonTeam>(`${this.apiUrl}/teams`, teamData).pipe(
      tap(newTeam => {
        const currentTeams = this.teamsSubject.value;
        this.teamsSubject.next([...currentTeams, newTeam]);
      })
    );
  }

  // Crear equipo desde sesiones de entrenamiento
  createTeamFromTrainingSessions(sessions: any[]): Observable<PokemonTeam> {
    const teamName = this.generateTeamName();
    
    // Mapear las sesiones de entrenamiento al formato del backend
    const teamMembers: PokemonTeamMemberCreate[] = sessions.map((session, index) => ({
      pokemon_id: session.pokemonId,
      pokemon_name: session.pokemonName,
      pokemon_sprite: session.pokemonSprite || '',
      pokemon_types: session.pokemonTypes || [],
      position: index + 1,
      level: 100,
      evs: session.currentEVs ? {
        hp: session.currentEVs.hp || 0,
        attack: session.currentEVs.attack || 0,
        defense: session.currentEVs.defense || 0,
        'special-attack': session.currentEVs.specialAttack || 0,
        'special-defense': session.currentEVs.specialDefense || 0,
        speed: session.currentEVs.speed || 0
      } : undefined
    }));

    const teamData: PokemonTeamCreate = {
      team_name: teamName,
      description: `Equipo entrenado el ${new Date().toLocaleDateString()}`,
      is_favorite: false,
      team_members: teamMembers
    };

    return this.http.post<PokemonTeam>(`${this.apiUrl}/teams`, teamData).pipe(
      tap(newTeam => {
        const currentTeams = this.teamsSubject.value;
        this.teamsSubject.next([...currentTeams, newTeam]);
      })
    );
  }

  // Actualizar un equipo existente
  updateTeam(teamId: number, teamData: PokemonTeamUpdate): Observable<PokemonTeam> {
    return this.enqueueWrite(teamId, () => this.putTeam(teamId, teamData));
  }

  private putTeam(teamId: number, teamData: PokemonTeamUpdate): Observable<PokemonTeam> {
    return this.http.put<PokemonTeam>(`${this.apiUrl}/teams/${teamId}`, teamData).pipe(
      tap(updatedTeam => this.replaceCachedTeam(teamId, updatedTeam))
    );
  }

  // Naturaleza y objeto solo se pueden editar con PUT, que recrea todos los miembros.
  // Cada suscripción relee el equipo: el estado local puede estar desfasado.
  // Sin reintento automático para no reescribir el equipo con datos viejos.
  updateTeamMemberLoadout(teamId: number, target: TeamMemberTarget, patch: LoadoutPatch): Observable<PokemonTeam> {
    const changes = sanitizeLoadoutPatch(patch);
    if (!changes) {
      return throwError(() => new Error('Invalid nature or held item'));
    }
    const { id, position, pokemon_id } = target;
    const member = { id, position, pokemon_id };

    return this.enqueueWrite(teamId, () => this.readTeam(teamId).pipe(
      switchMap(freshTeam => {
        this.unsyncedTeams.delete(teamId);
        let teamMembers: TeamMemberPayload[];
        try {
          teamMembers = buildLoadoutUpdate(freshTeam.team_members, member, changes);
        } catch (error) {
          // La lista en caché también está vieja; así reabrir el equipo muestra los datos actuales.
          if (error instanceof TeamChangedError) {
            this.replaceCachedTeam(teamId, freshTeam);
          }
          throw error;
        }
        return this.putTeam(teamId, { team_members: teamMembers }).pipe(
          this.withTimeout(TEAM_WRITE_TIMEOUT_MS),
          catchError(error => {
            if (!isUncertainOutcome(error)) throw error;
            return this.confirmLoadout(teamId, member, changes);
          })
        );
      })
    ));
  }

  private confirmLoadout(teamId: number, target: TeamMemberTarget, changes: LoadoutPatch): Observable<PokemonTeam> {
    return this.readTeam(teamId).pipe(
      catchError(() => {
        this.unsyncedTeams.add(teamId);
        return throwError(() => new LoadoutUnconfirmedError(null));
      }),
      switchMap(team => {
        this.replaceCachedTeam(teamId, team);
        return hasLoadout(team.team_members, target, changes)
          ? of(team)
          : throwError(() => new LoadoutUnconfirmedError(team));
      })
    );
  }

  private replaceCachedTeam(teamId: number, team: PokemonTeam): void {
    const teams = this.teamsSubject.value;
    const index = teams.findIndex(t => t.id === teamId);
    if (index !== -1) {
      teams[index] = team;
      this.teamsSubject.next([...teams]);
    }
  }

  // Eliminar un equipo
  deleteTeam(teamId: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/teams/${teamId}`).pipe(
      tap(() => {
        const teams = this.teamsSubject.value;
        const filteredTeams = teams.filter(t => t.id !== teamId);
        this.teamsSubject.next(filteredTeams);
      }),
      catchError(error => {
        // Si es 401, el equipo se eliminó pero el token expiró
        if (error.status === 401) {
          const teams = this.teamsSubject.value;
          const filteredTeams = teams.filter(t => t.id !== teamId);
          this.teamsSubject.next(filteredTeams);
        }
        throw error;
      })
    );
  }

  // Obtener un equipo por ID
  getTeamById(teamId: number): Observable<PokemonTeam> {
    return this.http.get<PokemonTeam>(`${this.apiUrl}/teams/${teamId}`);
  }

  // Activar/desactivar favorito
  toggleTeamFavorite(teamId: number): Observable<PokemonTeam> {
    return this.http.patch<PokemonTeam>(`${this.apiUrl}/teams/${teamId}/favorite`, {}).pipe(
      tap(updatedTeam => {
        // Una respuesta tardía no debe devolver miembros con ids viejos.
        const cached = this.teamsSubject.value.find(t => t.id === teamId);
        if (cached) {
          this.replaceCachedTeam(teamId, { ...cached, is_favorite: updatedTeam.is_favorite, updated_at: updatedTeam.updated_at });
        }
      })
    );
  }

  // Generar nombre automático para el equipo
  generateTeamName(): string {
    const teams = this.teamsSubject.value;
    const teamNumber = teams.length + 1;
    return `Equipo Pokémon ${teamNumber}`;
  }

  // Verificar si hay equipos disponibles
  hasTeams(): boolean {
    return this.teamsSubject.value.length > 0;
  }

  // Obtener equipos favoritos
  getFavoriteTeams(): PokemonTeam[] {
    return this.teamsSubject.value.filter(team => team.is_favorite);
  }

  // Guardar equipo seleccionado para entrenamiento
  setSelectedTeamForTraining(team: PokemonTeam): void {
    this.selectedTeamForTrainingSubject.next(team);
  }

  // Limpiar equipo seleccionado
  clearSelectedTeamForTraining(): void {
    this.selectedTeamForTrainingSubject.next(null);
  }

  // Cargar equipo guardado para entrenamiento (crea sesiones de training)
  loadTeamForTraining(teamId: number): Observable<LoadForTrainingResponse> {
    return this.http.post<LoadForTrainingResponse>(
      `${this.apiUrl}/teams/${teamId}/load-for-training`, 
      {}
    ).pipe(
      tap(() => {
        // Guardar el ID del equipo que está siendo entrenado
        localStorage.setItem('currentTrainingTeamId', teamId.toString());
      }),
      catchError(error => {
        throw error;
      })
    );
  }

  // Actualizar EVs del equipo guardado después de entrenar
  updateTeamEVs(teamId: number, updatedMembers: any[]): Observable<any> {
    return this.enqueueWrite(teamId, () => this.http.patch(
      `${this.apiUrl}/teams/${teamId}/update-evs`,
      { updated_members: updatedMembers }
    ).pipe(
      tap(() => {
        // EVs actualizados exitosamente
      }),
      catchError(error => {
        throw error;
      })
    ));
  }

  // Obtener ID del equipo actualmente en training
  getCurrentTrainingTeamId(): number | null {
    const teamId = localStorage.getItem('currentTrainingTeamId');
    return teamId ? parseInt(teamId) : null;
  }

  // Limpiar ID del equipo en training
  clearCurrentTrainingTeamId(): void {
    localStorage.removeItem('currentTrainingTeamId');
  }

  // Actualizar nickname de un miembro del equipo
  updateTeamMemberNickname(teamId: number, memberId: number, nickname?: string): Observable<any> {
    return this.enqueueWrite(teamId, () => this.http.patch(
      `${this.apiUrl}/teams/${teamId}/members/${memberId}/nickname`,
      { nickname: nickname || null }
    ).pipe(
      tap(() => {
        // Actualizar localmente
        const teams = this.teamsSubject.value;
        const teamIndex = teams.findIndex(t => t.id === teamId);
        if (teamIndex !== -1) {
          const memberIndex = teams[teamIndex].team_members.findIndex(m => m.id === memberId);
          if (memberIndex !== -1) {
            teams[teamIndex].team_members[memberIndex].nickname = nickname;
            this.teamsSubject.next([...teams]);
          }
        }
      }),
      catchError(error => {
        throw error;
      })
    ));
  }

  // Actualizar nivel de un miembro del equipo
  updateTeamMemberLevel(teamId: number, memberId: number, level: number): Observable<any> {
    return this.enqueueWrite(teamId, () => this.http.patch(
      `${this.apiUrl}/teams/${teamId}/members/${memberId}/level`,
      { level }
    ).pipe(
      tap(() => {
        // Actualizar localmente
        const teams = this.teamsSubject.value;
        const teamIndex = teams.findIndex(t => t.id === teamId);
        if (teamIndex !== -1) {
          const memberIndex = teams[teamIndex].team_members.findIndex(m => m.id === memberId);
          if (memberIndex !== -1) {
            teams[teamIndex].team_members[memberIndex].level = level;
            this.teamsSubject.next([...teams]);
          }
        }
      }),
      catchError(error => {
        throw error;
      })
    ));
  }

  updateTeamMemberMoves(
    teamId: number, 
    memberId: number, 
    moves: {
      move_1?: string;
      move_2?: string;
      move_3?: string;
      move_4?: string;
    }
  ): Observable<any> {
    return this.enqueueWrite(teamId, () => this.http.patch(
      `${this.apiUrl}/teams/${teamId}/members/${memberId}/moves`,
      moves
    ).pipe(
      tap(() => {
        // Actualizar localmente
        const teams = this.teamsSubject.value;
        const teamIndex = teams.findIndex(t => t.id === teamId);
        if (teamIndex !== -1) {
          const memberIndex = teams[teamIndex].team_members.findIndex(m => m.id === memberId);
          if (memberIndex !== -1) {
            // Actualizar cada movimiento si está presente
            if (moves.move_1 !== undefined) {
              teams[teamIndex].team_members[memberIndex].move_1 = moves.move_1 || undefined;
            }
            if (moves.move_2 !== undefined) {
              teams[teamIndex].team_members[memberIndex].move_2 = moves.move_2 || undefined;
            }
            if (moves.move_3 !== undefined) {
              teams[teamIndex].team_members[memberIndex].move_3 = moves.move_3 || undefined;
            }
            if (moves.move_4 !== undefined) {
              teams[teamIndex].team_members[memberIndex].move_4 = moves.move_4 || undefined;
            }
            this.teamsSubject.next([...teams]);
          }
        }
      }),
      catchError(error => {
        throw error;
      })
    ));
  }
}