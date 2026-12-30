import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  ViewChild,
  inject,
} from '@angular/core';
import { PokemonTeamsService } from '../../services/pokemon-team-service';
import {
  HELD_ITEMS,
  HELD_ITEM_MAX_LENGTH,
  heldItemLabel,
  parseHeldItem,
} from '../../shared/held-items';
import {
  PokemonTeam,
  PokemonTeamMemberResponse,
} from '../../shared/interfaces';
import { NATURES, findNature } from '../../shared/natures';
import {
  LoadoutPatch,
  LoadoutUnconfirmedError,
  TeamChangedError,
  hasLoadout,
  isSameSlot,
} from '../../shared/team-member-payload';

const NO_NATURE = 'Sin naturaleza';
const NO_ITEM = 'Sin objeto';
const SAVE_ERROR = 'No se pudieron guardar los cambios. Inténtalo de nuevo.';
const CHANGED_ERROR = 'El equipo cambió. Cierra y vuelve a abrirlo.';

interface LoadoutDraft {
  nature: string;
  item: string;
}

/** Inline editor for the nature and held item of a saved team member. */
@Component({
  selector: 'app-member-loadout',
  standalone: true,
  templateUrl: './member-loadout.html',
  styleUrl: './member-loadout.scss',
})
export class MemberLoadoutComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) teamId!: number;
  @Input({ required: true }) member!: PokemonTeamMemberResponse;
  /** Another edit of the team is open or in flight and could race with the PUT. */
  @Input() locked = false;
  @Input() lockedReason =
    'Termina la edición en curso para cambiar la naturaleza y el objeto.';
  @Output() saved = new EventEmitter<PokemonTeam>();
  @Output() savingChange = new EventEmitter<boolean>();
  /** The local member ids may be stale; see LoadoutUnconfirmedError. */
  @Output() syncFailed = new EventEmitter<
    TeamChangedError | LoadoutUnconfirmedError
  >();

  @ViewChild('editButton') private editButton?: ElementRef<HTMLButtonElement>;
  @ViewChild('natureSelect')
  private natureSelect?: ElementRef<HTMLSelectElement>;
  @ViewChild('saveButton') private saveButton?: ElementRef<HTMLButtonElement>;

  readonly natures = NATURES;
  readonly items = HELD_ITEMS;
  readonly itemMaxLength = HELD_ITEM_MAX_LENGTH;

  editing = false;
  saving = false;
  showSuccess = false;
  error: string | null = null;
  draft: LoadoutDraft = { nature: '', item: '' };
  /** Stored nature outside the catalog, offered as is so it is not lost. */
  unknownNature: string | null = null;

  /** Patch sent in a PUT whose outcome is unknown until the team is reread. */
  private unconfirmed: LoadoutPatch | null = null;
  private initial: LoadoutDraft = { nature: '', item: '' };
  private shown: { teamId: number; member: PokemonTeamMemberResponse } | null =
    null;
  private destroyed = false;
  private readonly teams = inject(PokemonTeamsService);
  private readonly cdr = inject(ChangeDetectorRef);

  ngOnChanges(): void {
    const previous = this.shown;
    this.shown = { teamId: this.teamId, member: this.member };
    // After a save the same member comes back with a new id; keep the notice.
    if (
      previous &&
      (previous.teamId !== this.teamId ||
        !isSameSlot(previous.member, this.member))
    ) {
      this.reset();
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
  }

  get natureText(): string {
    const stored = this.member.nature;
    if (!stored?.trim()) {
      return NO_NATURE;
    }
    return findNature(stored)?.label ?? stored;
  }

  get itemText(): string {
    const stored = this.member.held_item;
    return stored?.trim() ? heldItemLabel(stored) : NO_ITEM;
  }

  get hasNature(): boolean {
    return !!this.member.nature?.trim();
  }

  get hasItem(): boolean {
    return !!this.member.held_item?.trim();
  }

  get editDescription(): string | null {
    const ids = [
      this.showSuccess ? 'loadout-success' : '',
      this.locked ? 'loadout-locked-hint' : '',
    ].filter(Boolean);
    return ids.join(' ') || null;
  }

  get itemInvalid(): boolean {
    return this.itemTouched && !parseHeldItem(this.draft.item).valid;
  }

  get formLocked(): boolean {
    return this.saving || this.unconfirmed !== null;
  }

  get canSave(): boolean {
    return (
      this.editing &&
      !this.formLocked &&
      !this.locked &&
      !this.itemInvalid &&
      Object.keys(this.buildPatch()).length > 0
    );
  }

  private get itemTouched(): boolean {
    return this.draft.item !== this.initial.item;
  }

  startEditing(): void {
    if (this.locked || this.saving) {
      return;
    }
    this.reset();
    this.initial = this.readInitial();
    this.draft = { ...this.initial };
    this.editing = true;
    this.focusAfterRender(() => this.natureSelect);
  }

  cancel(): void {
    if (!this.editing || this.formLocked) {
      return;
    }
    this.reset();
    this.focusAfterRender(() => this.editButton);
  }

  onEscape(event: Event): void {
    if (this.editing) {
      event.stopPropagation();
      this.cancel();
    }
  }

  setNature(event: Event): void {
    this.draft.nature = (event.target as HTMLSelectElement).value;
  }

  setItem(event: Event): void {
    this.draft.item = (event.target as HTMLInputElement).value;
  }

  save(event?: Event): void {
    event?.preventDefault();
    if (!this.canSave) {
      return;
    }
    const { id, position, pokemon_id } = this.member;
    const teamId = this.teamId;
    const patch = this.buildPatch();
    this.error = null;
    this.setSaving(true);

    // Not cancelled on destroy: an aborted PUT may still be applied by the
    // server, and the service must refresh its cache with the new ids.
    this.teams
      .updateTeamMemberLoadout(teamId, { id, position, pokemon_id }, patch)
      .subscribe({
        next: (team) => {
          if (this.destroyed) {
            return;
          }
          this.setSaving(false);
          this.saved.emit(team);
          this.finishSaved();
        },
        error: (err: unknown) => {
          if (this.destroyed) {
            return;
          }
          this.error = SAVE_ERROR;
          if (err instanceof TeamChangedError) {
            this.error = CHANGED_ERROR;
            this.syncFailed.emit(err);
          } else if (err instanceof LoadoutUnconfirmedError) {
            if (err.team) {
              // Keep the draft so a retry uses the fresh member id.
              const fresh = err.team.team_members.find((m) =>
                isSameSlot(m, this.member),
              );
              if (fresh) {
                this.rebase(fresh);
              }
            } else {
              // The parent explains the lock and offers to reload the team.
              this.error = null;
              this.unconfirmed = patch;
              this.syncFailed.emit(err);
              this.setSaving(false);
              return;
            }
            this.syncFailed.emit(err);
          }
          this.setSaving(false);
          // Disabling the controls dropped focus; return it for a retry.
          this.focusAfterRender(() =>
            this.canSave ? this.saveButton : this.natureSelect,
          );
        },
      });
  }

  /** Settles an unconfirmed save with the reread team. False if none was pending. */
  resolveResync(team: PokemonTeam): boolean {
    const patch = this.unconfirmed;
    const fresh = team.team_members.find((m) => isSameSlot(m, this.member));
    if (!patch || !fresh) {
      return false;
    }
    this.unconfirmed = null;
    // The parent lifts the lock in the next render; focus needs it now.
    this.locked = false;
    if (hasLoadout(team.team_members, this.member, patch)) {
      this.member = fresh;
      this.finishSaved();
    } else {
      this.rebase(fresh);
      this.error = SAVE_ERROR;
      this.focusAfterRender(() =>
        this.canSave ? this.saveButton : this.natureSelect,
      );
    }
    return true;
  }

  private finishSaved(): void {
    this.reset();
    this.showSuccess = true;
    this.focusAfterRender(() => this.editButton);
  }

  private readInitial(): LoadoutDraft {
    const stored = this.member.nature;
    const known = findNature(stored);
    this.unknownNature = !known && stored?.trim() ? stored : null;
    return {
      nature: known?.slug ?? this.unknownNature ?? '',
      item: this.hasItem ? heldItemLabel(this.member.held_item) : '',
    };
  }

  // Fields the user did not edit follow the server, so a retry keeps them.
  private rebase(fresh: PokemonTeamMemberResponse): void {
    const natureEdited = this.draft.nature !== this.initial.nature;
    const itemEdited = this.itemTouched;
    const keptNature = natureEdited ? this.unknownNature : null;
    this.member = fresh;
    this.initial = this.readInitial();
    this.unknownNature ??= keptNature;
    if (!natureEdited) {
      this.draft.nature = this.initial.nature;
    }
    if (!itemEdited) {
      this.draft.item = this.initial.item;
    }
  }

  // Only edited fields are sent, so untouched values survive verbatim.
  private buildPatch(): LoadoutPatch {
    const patch: LoadoutPatch = {};
    if (this.draft.nature !== this.initial.nature) {
      patch.nature = this.draft.nature || null;
    }
    if (this.itemTouched) {
      const next = parseHeldItem(this.draft.item);
      const before = parseHeldItem(this.initial.item);
      if (next.valid && !(before.valid && before.value === next.value)) {
        patch.held_item = next.value;
      }
    }
    return patch;
  }

  private setSaving(saving: boolean): void {
    this.saving = saving;
    this.savingChange.emit(saving);
  }

  private reset(): void {
    this.editing = false;
    this.unconfirmed = null;
    this.showSuccess = false;
    this.error = null;
    this.unknownNature = null;
    this.initial = { nature: '', item: '' };
    this.draft = { ...this.initial };
  }

  private focusAfterRender(
    target: () => ElementRef<HTMLElement> | undefined,
  ): void {
    this.cdr.detectChanges();
    target()?.nativeElement.focus();
  }
}
