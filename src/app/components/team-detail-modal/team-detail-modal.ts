import { Component, Input, Output, EventEmitter, OnChanges, OnDestroy, OnInit, SimpleChanges, ViewChild, ElementRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { PokemonTeam, PokemonTeamMemberResponse } from '../../shared/interfaces';
import { PokemonService } from '../../services/pokemon.service';
import { PokemonTeamsService } from '../../services/pokemon-team-service';
import { ModalService } from '../../services/modal.service';
import { CustomValidators } from '../../shared/validators/custom-validators';
import { Router } from '@angular/router';
import { Observable, Subscription } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { MemberLoadoutComponent } from '../member-loadout/member-loadout';
import { LoadoutUnconfirmedError, TeamChangedError, isSameSlot } from '../../shared/team-member-payload';

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

type MemberField = 'nickname' | 'level' | 'moves';

interface PokemonMove {
  name: string;
  learnMethod: 'level-up' | 'egg' | 'machine' | 'tutor';
  level?: number;
}

@Component({
  selector: 'app-team-detail-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, MemberLoadoutComponent],
  templateUrl: './team-detail-modal.html',
  styleUrl: './team-detail-modal.scss'
})
export class TeamDetailModalComponent implements OnInit, OnChanges, OnDestroy {
  @Input() team: PokemonTeam | null = null;
  @Input() isVisible = false;
  @Output() closed = new EventEmitter<void>();
  @Output() trainTeam = new EventEmitter<PokemonTeam>();
  @Output() teamUpdated = new EventEmitter<PokemonTeam>();
  @ViewChild('nicknameInput') nicknameInput?: ElementRef<HTMLInputElement>;
  @ViewChild('levelInput') levelInput?: ElementRef<HTMLInputElement>;
  @ViewChild('dialog') dialog?: ElementRef<HTMLElement>;
  @ViewChild(MemberLoadoutComponent) loadout?: MemberLoadoutComponent;

  // El setter se ejecuta en cuanto el diálogo entra en el DOM.
  @ViewChild('dialogTitle') set dialogTitle(title: ElementRef<HTMLElement> | undefined) {
    this.title = title?.nativeElement;
    this.title?.focus();
  }
  private title?: HTMLElement;
  private returnFocusTo: HTMLElement | null = null;
  private globalModalOpen = false;
  private globalModalSub: Subscription;

  selectedPokemon: PokemonTeamMemberResponse | null = null;
  pokemonMoves: PokemonMove[] = [];
  loadingMoves = false;

  // Edición de nickname
  editingNickname = false;
  tempNickname = '';
  
  // Edición de nivel
  editingLevel = false;
  tempLevel = 50;

  editingMoves = false;
  tempMoves: string[] = ['', '', '', ''];

  // Guardar naturaleza u objeto recrea los ids de todos los miembros,
  // así que no puede coincidir con otra edición.
  savingLoadout = false;
  private pendingPatches = new Set<MemberField>();
  teamChanged = false;
  resyncing = false;
  resyncFailed = false;
  private draftPending = false;

  constructor(
    private pokemonService: PokemonService,
    private teamsService: PokemonTeamsService,
    private modalService: ModalService,
    private router: Router
  ) {
    this.globalModalSub = this.modalService.modalConfig$.subscribe(config => {
      this.globalModalOpen = config.isVisible;
    });
  }

  // En /equipos el modal vive siempre montado, así que la apertura se detecta aquí.
  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['isVisible']) return;
    if (this.isVisible && this.team) {
      const active = document.activeElement;
      this.returnFocusTo = active instanceof HTMLElement && active !== document.body ? active : null;
      this.resetSyncState();
      this.preselect();
    } else if (!changes['isVisible'].firstChange) {
      this.restoreFocus();
    }
  }

  ngOnInit(): void {
    this.preselect();
  }

  ngOnDestroy(): void {
    this.globalModalSub.unsubscribe();
  }

  private preselect(): void {
    if (!this.selectedPokemon && this.team && this.team.team_members.length > 0) {
      this.selectPokemon(this.team.team_members[0]);
    }
  }

  private restoreFocus(): void {
    const origin = this.returnFocusTo;
    this.returnFocusTo = null;
    if (origin?.isConnected) origin.focus();
  }

  private resetSyncState(): void {
    this.teamChanged = false;
    this.resyncing = false;
    this.resyncFailed = false;
    this.draftPending = false;
  }

  @HostListener('document:keydown', ['$event'])
  onDocumentKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.closeOnEscape(event);
    } else if (event.key === 'Tab') {
      this.trapFocus(event);
    }
  }

  // Se evalúa en keydown: los editores de mote y nivel cancelan en keyup y
  // para entonces ya estarían cerrados. `repeat` cubre mantener la tecla.
  private closeOnEscape(event: KeyboardEvent): void {
    if (!this.isVisible || !this.team || this.globalModalOpen || event.repeat) return;
    const editorOpen = this.editingNickname || this.editingLevel || this.editingMoves || !!this.loadout?.editing;
    if (editorOpen || this.savingLoadout || this.pendingPatches.size > 0) return;
    this.close();
  }

  trapFocus(event: KeyboardEvent): void {
    const dialog = this.dialog?.nativeElement;
    // El aviso global se superpone a este modal y necesita su propio foco.
    if (event.key !== 'Tab' || !dialog || this.globalModalOpen) return;

    const items = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE));
    const active = document.activeElement as HTMLElement | null;
    if (items.length === 0) {
      event.preventDefault();
      this.title?.focus();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const outside = !active || !dialog.contains(active);
    const beforeFirst = !!active && !outside && !!(active.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING);
    if (event.shiftKey ? outside || active === first || beforeFirst : outside || active === last) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  }

  get needsResync(): boolean {
    return !!this.team?.id && this.teamsService.needsResync(this.team.id);
  }

  get editsBlocked(): boolean {
    return this.savingLoadout || this.teamChanged || this.needsResync;
  }

  get loadoutLocked(): boolean {
    if (this.needsResync) return true;
    const writing = !!this.team?.id && this.teamsService.isTeamWriting(this.team.id);
    return this.editingNickname || this.editingLevel || this.editingMoves ||
      this.pendingPatches.size > 0 || (writing && !this.savingLoadout);
  }

  get loadoutLockedReason(): string {
    return this.needsResync
      ? 'Vuelve a cargar el equipo para seguir editando.'
      : 'Termina la edición en curso para cambiar la naturaleza y el objeto.';
  }

  onSyncFailed(error: TeamChangedError | LoadoutUnconfirmedError): void {
    if (error instanceof TeamChangedError) {
      this.teamChanged = true;
    } else if (error.team) {
      this.onLoadoutSaved(error.team);
    } else {
      this.draftPending = true;
      this.title?.focus();
    }
  }

  resyncTeam(): void {
    const teamId = this.team?.id;
    if (!teamId || this.resyncing) return;
    this.resyncing = true;
    this.resyncFailed = false;
    this.teamsService.resyncTeam(teamId).subscribe({
      next: team => {
        if (!this.isVisible || this.team?.id !== teamId) return;
        this.resetSyncState();
        this.onLoadoutSaved(team);
        if (!this.loadout?.resolveResync(team)) this.title?.focus();
      },
      error: () => {
        this.resyncing = false;
        this.resyncFailed = true;
      }
    });
  }

  onLoadoutSaved(team: PokemonTeam): void {
    const previous = this.selectedPokemon;
    this.team = team;
    // Los ids cambiaron y el orden no está garantizado: se busca por posición.
    const same = previous && team.team_members.find(m => isSameSlot(m, previous));
    if (same) {
      this.selectedPokemon = same;
    } else if (team.team_members.length > 0) {
      this.selectPokemon(team.team_members[0]);
    } else {
      this.selectedPokemon = null;
    }
    this.teamUpdated.emit(team);
  }

  // El editor puede cerrarse antes de que responda el PATCH.
  private trackPatch<T>(field: MemberField, request: Observable<T>): Observable<T> {
    this.pendingPatches.add(field);
    return request.pipe(finalize(() => this.pendingPatches.delete(field)));
  }

  // Al quitar un editor enfocado se dispara su blur; Enter ya habrá guardado.
  onEditorBlur(field: 'nickname' | 'level'): void {
    if (field === 'nickname' && this.editingNickname) this.saveNickname();
    if (field === 'level' && this.editingLevel) this.saveLevel();
  }

  close(): void {
    if (this.savingLoadout) return;
    this.isVisible = false;
    this.selectedPokemon = null;
    this.pokemonMoves = [];
    this.resetSyncState();
    this.cancelEditingNickname();
    this.cancelEditingLevel();
    this.cancelEditingMoves();
    this.restoreFocus();
    this.closed.emit();
  }

  // Cambiar de pestaña descartaría el borrador pendiente de confirmar.
  get tabsLocked(): boolean {
    return this.savingLoadout || this.draftPending;
  }

  selectPokemon(pokemon: PokemonTeamMemberResponse): void {
    if (this.tabsLocked) return;
    this.selectedPokemon = pokemon;
    this.loadPokemonMoves(pokemon.pokemon_id);
  }

  loadPokemonMoves(pokemonId: number): void {
    this.loadingMoves = true;
    this.pokemonMoves = [];

    this.pokemonService.getPokemonById(pokemonId).subscribe({
      next: (pokemon: any) => {
        // Extraer movimientos de la API
        if (pokemon.moves && Array.isArray(pokemon.moves)) {
          const allMoves: PokemonMove[] = [];

          pokemon.moves.forEach((moveData: any) => {
            // Iterar sobre todos los version_group_details para capturar todos los movimientos
            if (moveData.version_group_details && Array.isArray(moveData.version_group_details)) {
              moveData.version_group_details.forEach((versionDetail: any) => {
                const learnMethod = versionDetail.move_learn_method?.name || 'level-up';
                const level = versionDetail.level_learned_at || 0;
                const normalizedLevel = level > 0 ? level : undefined;
                
                // Evitar duplicados - comparar con el nivel normalizado
                const exists = allMoves.some(m => 
                  m.name === moveData.move.name && 
                  m.learnMethod === learnMethod &&
                  m.level === normalizedLevel
                );

                if (!exists) {
                  allMoves.push({
                    name: moveData.move.name,
                    learnMethod: learnMethod as 'level-up' | 'egg' | 'machine' | 'tutor',
                    level: normalizedLevel
                  });
                }
              });
            }
          });

          // Ordenar movimientos por nivel para level-up
          allMoves.sort((a, b) => {
            if (a.learnMethod === 'level-up' && b.learnMethod === 'level-up') {
              return (a.level || 0) - (b.level || 0);
            }
            return 0;
          });

          this.pokemonMoves = allMoves;
        }
        this.loadingMoves = false;
      },
      error: () => {
        this.loadingMoves = false;
        this.pokemonMoves = [];
      }
    });
  }

  getMovesByMethod(method: string): PokemonMove[] {
    return this.pokemonMoves.filter(m => m.learnMethod === method);
  }

  hasTrainedEVs(pokemon: PokemonTeamMemberResponse): boolean {
    if (!pokemon.evs) return false;
    const totalEVs = Object.values(pokemon.evs).reduce((sum, ev) => sum + ev, 0);
    return totalEVs > 0;
  }

  getTotalEVs(pokemon: PokemonTeamMemberResponse): number {
    if (!pokemon.evs) return 0;
    return Object.values(pokemon.evs).reduce((sum, ev) => sum + ev, 0);
  }

  onTrainTeam(): void {
    if (this.team && !this.savingLoadout) {
      this.trainTeam.emit(this.team);
      this.close();
    }
  }

  getLearnMethodLabel(method: string): string {
    const labels: { [key: string]: string } = {
      'level-up': 'Por Nivel',
      'egg': 'Movimiento Huevo',
      'machine': 'MT/MO',
      'tutor': 'Tutor'
    };
    return labels[method] || method;
  }

  // Métodos para editar nickname
  startEditingNickname(): void {
    if (!this.selectedPokemon || this.editsBlocked) return;
    this.editingNickname = true;
    this.tempNickname = this.selectedPokemon.nickname || '';
    setTimeout(() => this.nicknameInput?.nativeElement.focus(), 0);
  }

  cancelEditingNickname(): void {
    this.editingNickname = false;
    this.tempNickname = '';
  }

  saveNickname(): void {
    if (this.editsBlocked || this.pendingPatches.has('nickname')) return;
    if (!this.selectedPokemon || !this.team || !this.team.id) {
      this.cancelEditingNickname();
      return;
    }

    // Validar nickname con el validador de seguridad
    const nicknameValue = this.tempNickname.trim();
    const validator = CustomValidators.safeNickname();
    const validationResult = validator({ value: nicknameValue } as any);

    if (validationResult) {
      // Mostrar errores de validación
      if (validationResult['containsHtml']) {
        this.modalService.showError('El mote no puede contener código HTML');
      } else if (validationResult['maliciousScript']) {
        this.modalService.showError('El mote contiene contenido potencialmente peligroso');
      } else if (validationResult['invalidCharacters']) {
        this.modalService.showError('El mote contiene caracteres no permitidos. Solo se permiten letras, números, espacios y algunos símbolos básicos (-, _, \', ., !, ?)');
      } else if (validationResult['maxLength']) {
        this.modalService.showError('El mote no puede exceder 20 caracteres');
      }
      return;
    }

    // Actualizar el nickname en el backend
    const member = this.selectedPokemon;
    this.trackPatch('nickname', this.teamsService.updateTeamMemberNickname(
      this.team.id,
      this.selectedPokemon.id,
      nicknameValue || undefined
    )).subscribe({
      next: () => {
        member.nickname = nicknameValue || undefined;
        this.editingNickname = false;
        this.modalService.showSuccess('Mote actualizado correctamente');
      },
      error: (error: any) => {
        this.modalService.showError(error.error?.detail || 'Error al actualizar el mote');
        this.cancelEditingNickname();
      }
    });
  }

  // Métodos para editar nivel
  startEditingLevel(): void {
    if (!this.selectedPokemon || this.editsBlocked) return;
    this.editingLevel = true;
    this.tempLevel = this.selectedPokemon.level;
    setTimeout(() => this.levelInput?.nativeElement.focus(), 0);
  }

  cancelEditingLevel(): void {
    this.editingLevel = false;
    this.tempLevel = 50;
  }

  saveLevel(): void {
    if (this.editsBlocked || this.pendingPatches.has('level')) return;
    if (!this.selectedPokemon || !this.team || !this.team.id) {
      this.cancelEditingLevel();
      return;
    }

    // Validar nivel
    if (this.tempLevel < 1 || this.tempLevel > 100) {
      this.modalService.showError('El nivel debe estar entre 1 y 100');
      return;
    }

    // Actualizar el nivel en el backend
    const member = this.selectedPokemon;
    const level = this.tempLevel;
    this.trackPatch('level', this.teamsService.updateTeamMemberLevel(
      this.team.id,
      this.selectedPokemon.id,
      this.tempLevel
    )).subscribe({
      next: () => {
        member.level = level;
        this.editingLevel = false;
        this.modalService.showSuccess('Nivel actualizado correctamente');
      },
      error: (error: any) => {
        this.modalService.showError(error.error?.detail || 'Error al actualizar el nivel');
        this.cancelEditingLevel();
      }
    });  
  }

  startEditingMoves(): void {
    if (!this.selectedPokemon || this.editsBlocked) return;
    this.editingMoves = true;
    this.tempMoves = [
      this.selectedPokemon.move_1 || '',
      this.selectedPokemon.move_2 || '',
      this.selectedPokemon.move_3 || '',
      this.selectedPokemon.move_4 || ''
    ];
  }

  saveMoves(): void {
    if (this.editsBlocked || this.pendingPatches.has('moves')) return;
    if (!this.selectedPokemon || !this.team || !this.team.id) {
      this.cancelEditingMoves();
      return;
    }

    // Validar que al menos haya un movimiento
    const validMoves = this.tempMoves.filter(move => move.trim() !== '');
    if (validMoves.length === 0) {
      this.modalService.showError('Debes ingresar al menos un movimiento');
      return;
    }

    // Construir el objeto de movimientos en el formato correcto
    const movesData = {
      move_1: this.tempMoves[0]?.trim() || undefined,
      move_2: this.tempMoves[1]?.trim() || undefined,
      move_3: this.tempMoves[2]?.trim() || undefined,
      move_4: this.tempMoves[3]?.trim() || undefined
    };

    // Actualizar los movimientos en el backend
    const member = this.selectedPokemon;
    const savedMoves = [...this.tempMoves];
    this.trackPatch('moves', this.teamsService.updateTeamMemberMoves(
      this.team.id,
      this.selectedPokemon.id,
      movesData
    )).subscribe({
      next: () => {
        // Actualizar localmente solo después de éxito
        member.move_1 = savedMoves[0] || undefined;
        member.move_2 = savedMoves[1] || undefined;
        member.move_3 = savedMoves[2] || undefined;
        member.move_4 = savedMoves[3] || undefined;
        this.editingMoves = false;
        this.modalService.showSuccess('Movimientos actualizados correctamente');
      },
      error: (error: any) => {
        this.modalService.showError(error.error?.detail || 'Error al actualizar los movimientos');
        this.cancelEditingMoves();
      }
    });
  }

  getMoveNameForSlot(index: number): string {
    if (!this.selectedPokemon) return 'Vacío';
    
    const moves = [
      this.selectedPokemon.move_1,
      this.selectedPokemon.move_2,
      this.selectedPokemon.move_3,
      this.selectedPokemon.move_4
    ];
    
    return moves[index] || 'Vacío';
  }

  hasMoves(): boolean {
    if (!this.selectedPokemon) return false;
    
    return !!(
      this.selectedPokemon.move_1 ||
      this.selectedPokemon.move_2 ||
      this.selectedPokemon.move_3 ||
      this.selectedPokemon.move_4
    );
  }


  cancelEditingMoves(): void {
    this.editingMoves = false;
    this.tempMoves = ['', '', '', ''];
  }

  clearMoveSlot(index: number): void {
    this.tempMoves[index] = '';
  }
}

