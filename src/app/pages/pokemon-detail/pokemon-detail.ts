import { Component, DestroyRef, ElementRef, Injector, OnInit, afterNextRender, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule, TitleCasePipe } from '@angular/common';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable, Subject, TimeoutError, catchError, map, of, startWith, switchMap, timeout } from 'rxjs';
import { PokemonService, Pokemon } from '../../services/pokemon.service';
import { resolveDetailArtwork, typeNamesFromPokemon } from '../../shared/pokemon-artwork';
import { EvolutionChainComponent } from '../../components/evolution-chain/evolution-chain';
import { FormSelectorComponent } from '../../components/form-selector/form-selector';
import { TypeMatchupsComponent } from '../../components/type-matchups/type-matchups';

const STAT_LABELS: Record<string, string> = {
  hp: 'HP',
  attack: 'Ataque',
  defense: 'Defensa',
  'special-attack': 'Ataque Especial',
  'special-defense': 'Defensa Especial',
  speed: 'Velocidad'
};

export const DETAIL_REQUEST_TIMEOUT_MS = 15000;
const NOT_FOUND = 'No se encontró este Pokémon.';
const FALLBACK_TITLE = 'Detalle de Pokémon';
const titleCase = new TitleCasePipe();

interface DetailLoad {
  pokemon: Pokemon | null;
  error: string | null;
}

@Component({
  selector: 'app-pokemon-detail',
  standalone: true,
  imports: [
    CommonModule,
    TitleCasePipe,
    RouterLink,
    FormSelectorComponent,
    TypeMatchupsComponent,
    EvolutionChainComponent
  ],
  templateUrl: './pokemon-detail.html',
  styleUrls: ['../../components/detail-block.scss', './pokemon-detail.scss']
})
export class PokemonDetail implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly title = inject(Title);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly retries = new Subject<boolean>();
  private hasShownDetail = false;
  private loadId = 0;
  private shouldReveal = false;
  private focusedBefore: Element | null = null;

  pokemon: Pokemon | null = null;
  // Kept stable across change detection so the matchups block does not reload.
  typeNames: string[] = [];
  loading = false;
  error: string | null = null;
  canRetry = false;
  shiny = false;

  constructor(
    private route: ActivatedRoute,
    private pokemonService: PokemonService
  ) {}

  ngOnInit(): void {
    // Route reuse keeps this page alive when only the id changes.
    // switchMap drops the previous id so a slow response cannot replace the current one.
    this.route.paramMap
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        switchMap((params) =>
          this.retries.pipe(
            startWith(false),
            switchMap((isRetry) => this.loadDetail(params.get('id'), isRetry))
          )
        )
      )
      .subscribe((loaded) => {
        this.loading = false;
        this.pokemon = loaded.pokemon;
        this.typeNames = typeNamesFromPokemon(loaded.pokemon);
        this.error = loaded.error;
        this.updateTitle();
        this.revealNextDetail(loaded.pokemon !== null);
      });
  }

  get artworkUrl(): string {
    return resolveDetailArtwork(this.pokemon, this.shiny);
  }

  statLabel(statName: string): string {
    return STAT_LABELS[statName] || statName;
  }

  toggleShiny(): void {
    this.shiny = !this.shiny;
  }

  retry(): void {
    this.retries.next(true);
  }

  // The router keeps the previous scroll offset, whether it comes from another
  // page or from a link far down this one, so every load starts at the top.
  private beginReveal(isRetry: boolean): void {
    const doc = this.host.nativeElement.ownerDocument;
    this.loadId++;
    this.focusedBefore = doc.activeElement;
    // The link or button that triggered this load is about to be destroyed.
    this.shouldReveal = this.hasShownDetail || isRetry;
    doc.defaultView?.scrollTo(0, 0);
  }

  private revealNextDetail(found: boolean): void {
    this.hasShownDetail ||= found;
    if (!this.shouldReveal) {
      return;
    }
    const loadId = this.loadId;
    const focusedBefore = this.focusedBefore;
    afterNextRender(
      () => {
        const host = this.host.nativeElement;
        const target = host.querySelector<HTMLElement>(found ? 'h1' : '.detail-error');
        if (!target || loadId !== this.loadId) {
          return;
        }
        const doc = host.ownerDocument;
        const active = doc.activeElement;
        const focusIsLost = !active || active === doc.body || !active.isConnected;
        // Safari leaves focus where it was before the click; only focus moved meanwhile is kept.
        if (active !== focusedBefore && !focusIsLost) {
          return;
        }
        target.focus({ preventScroll: true });
        const view = doc.defaultView;
        const box = target.getBoundingClientRect();
        if (!view) {
          return;
        }
        // scroll-padding-top is the strip covered by the sticky header.
        const covered = parseFloat(view.getComputedStyle(doc.documentElement).scrollPaddingTop) || 0;
        // On short screens the stacked artwork pushes the heading below the fold.
        if (box.top < covered || box.bottom > view.innerHeight) {
          target.scrollIntoView({ block: 'start' });
        }
      },
      { injector: this.injector }
    );
  }

  // On route reuse paramMap emits before the router reapplies the static title,
  // so the update waits a microtask or a cached name would be overwritten.
  private updateTitle(): void {
    queueMicrotask(() => {
      if (this.destroyRef.destroyed) {
        return;
      }
      const page = this.pokemon ? titleCase.transform(this.pokemon.name) : FALLBACK_TITLE;
      this.title.setTitle(`${page} | Battle Pokemon`);
    });
  }

  private loadDetail(rawId: string | null, isRetry: boolean): Observable<DetailLoad> {
    this.shiny = false;
    this.pokemon = null;
    this.error = null;
    this.updateTitle();
    this.beginReveal(isRetry);

    const id = Number(rawId);
    this.canRetry = !!rawId && Number.isInteger(id) && id >= 1;
    if (!this.canRetry) {
      this.loading = false;
      return of({ pokemon: null, error: NOT_FOUND });
    }

    this.loading = true;
    const request$ = this.pokemonService.getPokemonById(id);
    return request$.pipe(
      timeout(DETAIL_REQUEST_TIMEOUT_MS),
      map((pokemon) => ({ pokemon, error: null })),
      // S5k asks for a visible miss; a failed fetch uses the same empty state.
      catchError((err: unknown) => {
        if (err instanceof TimeoutError) {
          // Otherwise a retry, or coming back later, would rejoin the hung request.
          this.pokemonService.evictPokemonRequest(id, request$);
        }
        return of({ pokemon: null, error: NOT_FOUND });
      })
    );
  }
}
