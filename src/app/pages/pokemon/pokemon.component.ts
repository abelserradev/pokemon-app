import { Component, ElementRef, Injector, OnInit, OnDestroy, ViewChild, afterNextRender, inject } from '@angular/core';
import { CommonModule, AsyncPipe, TitleCasePipe } from '@angular/common';
import { FormsModule, NgModel } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { firstValueFrom, catchError, of, Subscription } from 'rxjs';
import { PokemonService, Pokemon, PokemonSuggestion } from '../../services/pokemon.service';
import { PokemonCacheService } from '../../services/pokemon-cache.service';
import { LoadingService, LoadingState } from '../../services/loading.service';
import { LoadingComponent } from '../../components/loading/loading';
import { FavoritesService } from '../../services/favorites.service';
import { PokemonTypeService } from '../../services/pokemon-type.service';
import { maxNationalIdOf, normalizeSearch, parseSearch } from '../../shared/pokemon-search';
import { POKEMON_TYPES, isKnownType, typeLabel } from '../../shared/pokemon-types';
import { clampPage, countPages, idsInRange, isTouchDevice, mapWithLimit, pageSlice } from './pokemon-list.helpers';

const NOT_FOUND_ERROR = 'No se encontró el Pokémon. Intenta con otro nombre.';
const FILTER_ERROR = 'No se pudo cargar el filtro por tipo.';
const EMPTY_PAGE_ERROR = 'No hay Pokémon para mostrar en esta página.';

const MAX_PARALLEL_DETAILS = 6;
const titleCase = new TitleCasePipe();

interface Generation {
  number: number;
  name: string;
  start: number;
  end: number;
}


@Component({
  selector: 'app-pokemon',
  standalone: true,
  imports: [CommonModule, AsyncPipe, LoadingComponent, FormsModule, RouterLink],
  templateUrl: './pokemon.html',
  styleUrl: './pokemon.scss'
})

export class PokemonComponent implements OnInit, OnDestroy {
  generations = [
    { number: 1, name: 'Gen 1', start: 1, end: 151 },
    { number: 2, name: 'Gen 2', start: 152, end: 251 },
    { number: 3, name: 'Gen 3', start: 252, end: 386 },
    { number: 4, name: 'Gen 4', start: 387, end: 493 },
    { number: 5, name: 'Gen 5', start: 494, end: 649 },
    { number: 6, name: 'Gen 6', start: 650, end: 721 },
    { number: 7, name: 'Gen 7', start: 722, end: 809 },
    { number: 8, name: 'Gen 8', start: 810, end: 898 },
    { number: 9, name: 'Gen 9', start: 899, end: 1025 }
  ];

  selectedGeneration = 1;
  currentPage = 1;
  pokemonList: Pokemon[] = [];
  loading = false;
  error: string | null = null;
  totalPages = 0;
  pokemonPerPage = 20;
  loadingState$!: Observable<LoadingState>;
  isDropdownOpen = false;
  private subscriptions = new Subscription();
  searchQuery = '';
  searchSuggestions: PokemonSuggestion[] = [];
  showSuggestions = false;
  searchedPokemon: Pokemon | null = null;
  isSearchMode = false;
  statsVisible = isTouchDevice();
  readonly pokemonTypes = POKEMON_TYPES;
  selectedType = '';
  /** Matches of the active filter; null while unknown or without a filter. */
  filteredTotal: number | null = null;
  // Only the latest list load or search may touch the view.
  private loadId = 0;
  /** Details of the visible page that failed while others loaded. */
  missingCount = 0;
  announcement = '';
  private announceFilterCleared = false;
  // True until the list for the current selection has loaded completely.
  private listPending = true;
  // Unlike listPending, this is false on a partial page so pagination keeps working.
  private listLoading = true;
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly injector = inject(Injector);
  private initializing = false;
  @ViewChild('searchModel') private searchModel?: NgModel;

  constructor(
    private pokemonService: PokemonService,
    private cacheService: PokemonCacheService,
    private loadingService: LoadingService,
    private favoritesService: FavoritesService,
    private typeService: PokemonTypeService
  ) {}

  ngOnInit(): void {
    this.loadingState$ = this.loadingService.loading$;

    const savedFilter = this.cacheService.getTypeFilter();
    if (savedFilter && isKnownType(savedFilter.type)) {
      this.selectedType = savedFilter.type;
      this.currentPage = savedFilter.page;
    }

    // Suscribirse a cambios de generación y página
    this.initializing = true;
    this.subscriptions.add(
      this.cacheService.getCurrentGeneration().subscribe(gen => {
        if (gen !== this.selectedGeneration) {
          this.selectedGeneration = gen;
          if (this.initializing) return;
          this.setPage(1);
          void this.loadPokemon();
        }
      })
    );

    this.subscriptions.add(
      this.cacheService.getCurrentPage().subscribe(page => {
        // While filtering, the saved page belongs to the unfiltered list.
        if (!this.selectedType && page !== this.currentPage) {
          this.currentPage = page;
          if (this.initializing) return;
          void this.loadPokemon();
        }
      })
    );
    this.initializing = false;

    void this.loadPokemon();
  }

  ngOnDestroy(): void {
    this.loadId++;
    if (this.loading) {
      this.loadingService.hide();
    }
    this.subscriptions.unsubscribe();
  }

  get selectedTypeLabel(): string {
    return typeLabel(this.selectedType);
  }

  toggleStats(): void {
    this.statsVisible = !this.statsVisible;
  }

  // Método para generar el array de páginas
  getPageArray(): number[] {
    return Array.from({ length: this.totalPages }, (_, i) => i + 1);
  }

  get filterSummary(): string {
    return `${this.filteredTotal} Pokémon de tipo ${this.selectedTypeLabel} en Gen ${this.selectedGeneration}`;
  }

  get filterEmptyMessage(): string {
    return `No hay Pokémon de tipo ${this.selectedTypeLabel} en Gen ${this.selectedGeneration}.`;
  }

  get partialMessage(): string {
    return `No se pudieron cargar ${this.missingCount} Pokémon de esta página.`;
  }

  async selectGeneration(generation: number): Promise<void> {
    this.resetSearch();
    this.selectedGeneration = generation;
    this.setPage(1);
    this.isDropdownOpen = false;
    this.cacheService.setCurrentGeneration(generation);
    // The unfiltered page of the previous generation may not exist in this one.
    this.cacheService.setCurrentPage(1);
    await this.loadPokemon();
  }

  async selectGenerationFromDropdown(generation: number, toggle: HTMLElement): Promise<void> {
    toggle.focus();
    await this.selectGeneration(generation);
  }

  closeDropdown(toggle: HTMLElement): void {
    if (this.isDropdownOpen) {
      this.isDropdownOpen = false;
      toggle.focus();
    }
  }

  async changePage(page: number): Promise<void> {
    // totalPages still describes the previous list until the current load ends.
    if (this.listLoading) return;
    if (page >= 1 && page <= this.totalPages) {
      const pageChanged = page !== this.currentPage;
      const focusedBefore = document.activeElement;
      this.setPage(page);
      if (!this.selectedType) {
        this.cacheService.setCurrentPage(page);
      }
      const loadId = this.loadId + 1;
      await this.loadPokemon();
      if (pageChanged && loadId === this.loadId) {
        this.revealResults(loadId, focusedBefore);
      }
    }
  }

  get resultsLabel(): string {
    const paged = this.totalPages > 1 && !this.loading && !this.error && !this.isSearchMode;
    return paged
      ? `Resultados, página ${this.currentPage} de ${this.totalPages}`
      : 'Resultados';
  }

  async applyTypeFilter(type: string): Promise<void> {
    this.resetSearch();
    const nextType = isKnownType(type) ? type : '';
    this.announceFilterCleared = !!this.selectedType && !nextType;
    this.selectedType = nextType;
    this.setPage(1);
    if (!this.selectedType) {
      this.cacheService.setCurrentPage(1);
    }
    await this.loadPokemon();
  }

  async clearTypeFilter(focusTarget?: HTMLElement): Promise<void> {
    // The clear button disappears with the filter, so focus needs a new home.
    focusTarget?.focus();
    await this.applyTypeFilter('');
  }

  private setPage(page: number): void {
    this.currentPage = page;
    this.cacheService.setTypeFilter(
      this.selectedType ? { type: this.selectedType, page } : null
    );
  }

  private async loadPokemon(): Promise<void> {
    const gen = this.generations.find(g => g.number === this.selectedGeneration);
    if (!gen) return;

    const loadId = ++this.loadId;
    const type = this.selectedType;
    this.listPending = true;
    this.listLoading = true;
    this.filteredTotal = null;
    this.missingCount = 0;
    this.announcement = '';

    // Hide the previous list now; the freshness probe can take a while.
    if (type) {
      this.startFilterLoading(type);
    } else if (!this.cacheService.getPokemon(gen.number, this.currentPage)?.length) {
      this.startListLoading(gen);
    }

    // Probe PokeAPI count before trusting durable pages (invalidates when new species appear).
    await this.cacheService.ensureFreshness();
    if (loadId !== this.loadId) return;
    this.syncGenerationBoundsFromApiCount();

    if (type) {
      await this.loadFilteredPokemon(type, gen, loadId);
    } else {
      await this.loadGenerationPage(gen, loadId);
    }
    if (loadId === this.loadId) {
      this.listLoading = false;
      this.announceList();
    }
  }

  private startListLoading(gen: Generation): void {
    this.startLoading('Cargando Pokemon...', '¡Explorando la generación ' + gen.number + '!');
  }

  private startFilterLoading(type: string): void {
    this.startLoading('Filtrando Pokémon...', '¡Buscando Pokémon de tipo ' + typeLabel(type) + '!');
  }

  private announceList(): void {
    const parts: string[] = [];
    if (this.announceFilterCleared) {
      parts.push('Filtro quitado.');
      this.announceFilterCleared = false;
    }
    if (!this.error) {
      if (this.selectedType && this.filteredTotal !== null) {
        parts.push(this.filteredTotal ? `${this.filterSummary}.` : this.filterEmptyMessage);
        if (this.totalPages > 1) parts.push(`Página ${this.currentPage} de ${this.totalPages}.`);
      }
      if (this.missingCount) parts.push(this.partialMessage);
    }
    this.announcement = parts.join(' ');
  }

  private async loadGenerationPage(gen: Generation, loadId: number): Promise<void> {
    const page = this.currentPage;
    const totalInGen = gen.end - gen.start + 1;
    if (this.cacheService.hasPokemon(gen.number, page)) {
      const cachedPage = this.cacheService.getPokemon(gen.number, page)!;
      // Empty pages from the old Gen 9 overflow must not be treated as a hit.
      if (cachedPage.length > 0) {
        this.showList(cachedPage, totalInGen, cachedPage.length);
        this.stopLoading();
        return;
      }
    }

    this.startListLoading(gen);

    try {
      const startId = gen.start + (page - 1) * this.pokemonPerPage;
      const endId = Math.min(startId + this.pokemonPerPage - 1, gen.end);

      const pokemonIds = Array.from(
        { length: endId - startId + 1 },
        (_, i) => startId + i
      );

      const loaded = await this.fetchPokemon(pokemonIds, loadId);
      if (loadId !== this.loadId) return;

      this.showList(loaded, totalInGen, pokemonIds.length);
      if (loaded.length === 0) return;

      // A cached partial page would hide the missing Pokémon for good.
      if (!this.missingCount) {
        this.cacheService.setPokemon(gen.number, page, loaded);
      }
      this.trackVisiblePokemon();
    } catch (error) {
      if (loadId === this.loadId) {
        this.error = 'Error al cargar los Pokemon';
      }
    } finally {
      if (loadId === this.loadId) this.stopLoading();
    }
  }

  // Filtered pages stay out of the gen/page cache; only the per-id cache is shared.
  private async loadFilteredPokemon(type: string, gen: Generation, loadId: number): Promise<void> {
    try {
      const typeData = await firstValueFrom(
        this.typeService.getType(type).pipe(catchError(() => of(null)))
      );
      if (loadId !== this.loadId) return;

      if (!typeData) {
        this.pokemonList = [];
        this.totalPages = 0;
        this.error = FILTER_ERROR;
        return;
      }

      const ids = idsInRange(typeData.pokemonIds, gen);
      if (ids.length === 0) {
        this.pokemonList = [];
        this.totalPages = 0;
        this.filteredTotal = 0;
        this.listPending = false;
        return;
      }

      this.setPage(clampPage(this.currentPage, countPages(ids.length, this.pokemonPerPage)));
      const pageIds = pageSlice(ids, this.currentPage, this.pokemonPerPage);
      const loaded = await this.fetchPokemon(pageIds, loadId);
      if (loadId !== this.loadId) return;

      this.showList(loaded, ids.length, pageIds.length);
      this.filteredTotal = ids.length;
    } catch (error) {
      if (loadId === this.loadId) {
        this.error = FILTER_ERROR;
      }
    } finally {
      if (loadId === this.loadId) this.stopLoading();
    }
  }

  // getPokemonById hits durable/memory cache per id — only misses hit the network.
  private async fetchPokemon(ids: number[], loadId: number): Promise<Pokemon[]> {
    const results = await mapWithLimit(
      ids,
      MAX_PARALLEL_DETAILS,
      id =>
        firstValueFrom(
          this.pokemonService.getPokemonById(id).pipe(
            catchError(() => of(null))
          )
        ),
      () => loadId !== this.loadId
    );
    return results.filter((p): p is Pokemon => p !== null);
  }

  private showList(pokemon: Pokemon[], total: number, expected: number): void {
    this.pokemonList = pokemon;
    this.totalPages = countPages(total, this.pokemonPerPage);
    this.listPending = pokemon.length < expected || pokemon.length === 0;
    this.missingCount = pokemon.length ? expected - pokemon.length : 0;
    this.error = pokemon.length === 0 ? EMPTY_PAGE_ERROR : null;
  }

  private startLoading(message: string, subMessage: string): void {
    this.loading = true;
    this.error = null;
    this.loadingService.show(message, subMessage, false);
  }

  private stopLoading(): void {
    if (this.loading) {
      this.loading = false;
      this.loadingService.hide();
    }
  }

  /**
   * Gen 9 ends at the last national species. /pokemon count includes forms
   * (10001+) and must not stretch the generation into the empty 1026–10000 gap.
   */
  private syncGenerationBoundsFromApiCount(): void {
    const gen9 = this.generations.find((g) => g.number === 9);
    if (gen9) {
      gen9.end = maxNationalIdOf(this.cacheService.getCatalogNames());
    }
  }

  onSearchInput(): void {
    this.searchSuggestions = this.pokemonService.searchPokemon(this.searchQuery, 8);
    this.showSuggestions = this.searchSuggestions.length > 0;
  }

  // A suggestion is an exact catalog name, so it skips id, type and prefix resolution.
  async selectSuggestion(suggestion: PokemonSuggestion): Promise<void> {
    this.searchQuery = suggestion.name;
    this.showSuggestions = false;
    await this.runSearch(this.pokemonService.getPokemonByName(normalizeSearch(suggestion.name)));
  }

  async searchPokemon(): Promise<void> {
    const catalog = this.cacheService.getCatalogNames();
    const search = parseSearch(this.searchQuery, catalog, maxNationalIdOf(catalog));

    switch (search.kind) {
      case 'empty':
        this.clearSearch();
        return;
      case 'type':
        await this.applyTypeFilter(search.slug);
        return;
      case 'invalid-id':
        this.loadId++;
        this.announcement = '';
        this.stopLoading();
        this.showSuggestions = false;
        this.error = NOT_FOUND_ERROR;
        return;
      case 'id':
        await this.runSearch(this.pokemonService.getPokemonById(search.id));
        return;
      case 'name':
        await this.runSearch(this.pokemonService.getPokemonByName(search.slug));
        return;
    }
  }

  private async runSearch(request$: Observable<Pokemon>): Promise<void> {
    const loadId = ++this.loadId;
    this.showSuggestions = false;
    this.announcement = '';
    this.startLoading('Buscando Pokémon...', '¡Rastreando a ' + this.searchQuery + '!');

    try {
      const pokemon = await firstValueFrom(
        request$.pipe(
          catchError(() => of(null))
        )
      );
      if (loadId !== this.loadId) return;

      if (pokemon) {
        this.searchedPokemon = pokemon;
        this.isSearchMode = true;
        this.showSuggestions = false;
        this.announcement = `Resultado de búsqueda: ${titleCase.transform(pokemon.name)}.`;
        this.trackPokemon(pokemon);
      } else {
        this.error = NOT_FOUND_ERROR;
      }
    } catch (error) {
      if (loadId === this.loadId) {
        this.error = 'Error al buscar el Pokémon';
      }
    } finally {
      if (loadId === this.loadId) this.stopLoading();
    }
  }

  // Limpiar búsqueda y volver al modo normal
  clearSearch(focusTarget?: HTMLElement): void {
    this.loadId++;
    this.announcement = '';
    focusTarget?.focus();
    this.resetSearch();
    this.stopLoading();
    // The search may have interrupted a list load, or the list itself had failed.
    if (this.listPending) {
      void this.loadPokemon();
    }
  }

  private resetSearch(): void {
    this.searchQuery = '';
    // ngModel skips the write when text is typed and cleared within one detection cycle.
    this.searchModel?.control.setValue('');
    this.searchedPokemon = null;
    this.searchSuggestions = [];
    this.showSuggestions = false;
    this.isSearchMode = false;
    this.error = null;
  }

  backToList(): void {
    this.clearSearch();
    this.restoreFocus();
  }

  // Waits for the render that removes the pressed control. Focus the user
  // already moved elsewhere is left alone.
  private restoreFocus(): void {
    const host = this.host.nativeElement;
    afterNextRender(() => {
      if (!this.focusIsLost()) return;
      host.querySelector<HTMLElement>('.pokemon-content')?.focus();
    }, { injector: this.injector });
  }

  // Runs once the new page is rendered: while loading, the document is too
  // short to reach the top of the results. Focus goes there too, so the next
  // Tab lands on the first card instead of jumping back to the pagination.
  private revealResults(loadId: number, focusedBefore: Element | null): void {
    const host = this.host.nativeElement;
    afterNextRender(() => {
      const content = host.querySelector<HTMLElement>('.pokemon-content');
      if (!content || loadId !== this.loadId) return;
      const active = document.activeElement;
      // Cached pages keep the pressed button focused, and Safari leaves focus
      // wherever it was before the click. Only focus moved meanwhile is kept.
      const movedAway = active !== focusedBefore && !content.contains(active) && !this.focusIsLost();
      if (movedAway) return;
      content.focus({ preventScroll: true });
      // html's scroll-padding-top keeps the results clear of the sticky header.
      content.scrollIntoView({ block: 'start' });
    }, { injector: this.injector });
  }

  private focusIsLost(): boolean {
    const active = document.activeElement;
    return !active || active === document.body || !active.isConnected;
  }

  // El botón de error no puede solo ocultar el mensaje: la grilla seguiría vacía.
  // Recarga la generación, el filtro y la página ya seleccionados.
  async retryLoad(): Promise<void> {
    this.resetSearch();
    this.restoreFocus();
    await this.loadPokemon();
  }

  // Manejar Enter en el input de búsqueda
  onSearchKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      this.searchPokemon();
    } else if (event.key === 'Escape') {
      this.showSuggestions = false;
    }
  }

  // Cerrar sugerencias al hacer click fuera
  closeSuggestions(): void {
    setTimeout(() => {
      this.showSuggestions = false;
    }, 200);
  }

  private trackVisiblePokemon(): void {
    // Trackear solo los primeros 3 Pokémon de la página actual
    this.pokemonList.slice(0, 3).forEach(pokemon => {
      if (pokemon) this.trackPokemon(pokemon);
    });
  }

  private trackPokemon(pokemon: Pokemon): void {
    const pokemonData = {
      pokemon_id: pokemon.id,
      pokemon_name: pokemon.name,
      pokemon_sprite: pokemon.sprites?.front_default || pokemon.sprites?.other?.['official-artwork']?.front_default,
      pokemon_types: pokemon.types?.map(t => t.type.name) || []
    };

    this.favoritesService.trackPokemonSearch(pokemonData).subscribe({
      error: () => {}
    });
  }

  getStatName(statName: string): string {
    const statNames: { [key: string]: string } = {
      'hp': 'HP',
      'attack': 'Ataque',
      'defense': 'Defensa',
      'special-attack': 'Ataque Especial',
      'special-defense': 'Defensa Especial',
      'speed': 'Velocidad'
    };
    return statNames[statName] || statName;
  }

  toggleDropdown(): void {
    this.isDropdownOpen = !this.isDropdownOpen;
  }

  getCurrentGenerationName(): string {
    const currentGen = this.generations.find(gen => gen.number === this.selectedGeneration);
    return currentGen ? currentGen.name : 'Gen 1';
  }
}
