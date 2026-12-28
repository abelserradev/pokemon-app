import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule, AsyncPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { firstValueFrom, catchError, of, Subscription } from 'rxjs';
import { PokemonService, Pokemon, PokemonSuggestion } from '../../services/pokemon.service';
import { PokemonCacheService } from '../../services/pokemon-cache.service';
import { LoadingService, LoadingState } from '../../services/loading.service';
import { LoadingComponent } from '../../components/loading/loading';
import { FavoritesService } from '../../services/favorites.service';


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

  constructor(
    private pokemonService: PokemonService,
    private cacheService: PokemonCacheService,
    private loadingService: LoadingService,
    private favoritesService: FavoritesService
  ) {}

  ngOnInit(): void {
    this.loadingState$ = this.loadingService.loading$;

    // Suscribirse a cambios de generación y página
    this.subscriptions.add(
      this.cacheService.getCurrentGeneration().subscribe(gen => {
        if (gen !== this.selectedGeneration) {
          this.selectedGeneration = gen;
          this.currentPage = 1;
          void this.loadPokemon();
        }
      })
    );

    this.subscriptions.add(
      this.cacheService.getCurrentPage().subscribe(page => {
        if (page !== this.currentPage) {
          this.currentPage = page;
          void this.loadPokemon();
        }
      })
    );

    void this.loadPokemon();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  // Método para generar el array de páginas
  getPageArray(): number[] {
    return Array.from({ length: this.totalPages }, (_, i) => i + 1);
  }

  async selectGeneration(generation: number): Promise<void> {
    this.selectedGeneration = generation;
    this.currentPage = 1;
    this.isDropdownOpen = false;
    this.cacheService.setCurrentGeneration(generation);
    this.cacheService.setCurrentPage(1);
    await this.loadPokemon();
  }

  async changePage(page: number): Promise<void> {
    if (page >= 1 && page <= this.totalPages) {
      this.currentPage = page;
      this.cacheService.setCurrentPage(page);
      await this.loadPokemon();
    }
  }

  private async loadPokemon(): Promise<void> {
    const gen = this.generations.find(g => g.number === this.selectedGeneration);
    if (!gen) return;

    // Probe PokeAPI count before trusting durable pages (invalidates when new species appear).
    await this.cacheService.ensureFreshness();
    this.syncGenerationBoundsFromApiCount();

    const totalInGen = gen.end - gen.start + 1;
    if (this.cacheService.hasPokemon(this.selectedGeneration, this.currentPage)) {
      const cachedPage = this.cacheService.getPokemon(this.selectedGeneration, this.currentPage)!;
      // Empty pages from the old Gen 9 overflow must not be treated as a hit.
      if (cachedPage.length > 0) {
        this.pokemonList = cachedPage;
        this.error = null;
        this.calculateTotalPages(totalInGen);
        return;
      }
    }

    this.loading = true;
    this.error = null;
    this.loadingService.show('Cargando Pokemon...', '¡Explorando la generación ' + this.selectedGeneration + '!', false);

    try {
      const startId = gen.start + (this.currentPage - 1) * this.pokemonPerPage;
      const endId = Math.min(startId + this.pokemonPerPage - 1, gen.end);

      const pokemonIds = Array.from(
        { length: endId - startId + 1 },
        (_, i) => startId + i
      );

      // getPokemonById hits durable/memory cache per id — only misses hit the network.
      const pokemonPromises = pokemonIds.map(id =>
        firstValueFrom(
          this.pokemonService.getPokemonById(id).pipe(
            catchError(() => of(null))
          )
        )
      );

      const results = await Promise.all(pokemonPromises);
      this.pokemonList = results.filter((p): p is Pokemon => p !== null);

      this.calculateTotalPages(totalInGen);
      if (this.pokemonList.length === 0) {
        this.error = 'No hay Pokémon para mostrar en esta página.';
        return;
      }

      this.cacheService.setPokemon(this.selectedGeneration, this.currentPage, this.pokemonList);
      this.trackVisiblePokemon();
    } catch (error) {
      this.error = 'Error al cargar los Pokemon';
    } finally {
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
    if (!gen9) {
      return;
    }

    const nationalMax = this.nationalSpeciesMaxFromCatalog();
    gen9.end = nationalMax > 1025 ? nationalMax : 1025;
  }

  /** National ids stay below 10001; form resources start at 10001. */
  private nationalSpeciesMaxFromCatalog(): number {
    const catalog = this.cacheService.getCatalogNames();
    let maxNationalId = 0;
    for (const entry of catalog) {
      if (entry.id >= 1 && entry.id < 10001 && entry.id > maxNationalId) {
        maxNationalId = entry.id;
      }
    }
    return maxNationalId;
  }
  onSearchInput(): void {
    if (this.searchQuery.length < 2) {
      this.searchSuggestions = [];
      this.showSuggestions = false;
      return;
    }

    this.searchSuggestions = this.pokemonService.searchPokemon(this.searchQuery, 8);
    this.showSuggestions = this.searchSuggestions.length > 0;
  }

  // Seleccionar un pokémon de las sugerencias
  async selectSuggestion(suggestion: PokemonSuggestion): Promise<void> {
    this.searchQuery = suggestion.name;
    this.showSuggestions = false;
    await this.searchPokemon();
  }

  // Buscar pokémon específico
  async searchPokemon(): Promise<void> {
    if (!this.searchQuery || this.searchQuery.length < 2) {
      this.clearSearch();
      return;
    }

    this.loading = true;
    this.error = null;
    this.loadingService.show('Buscando Pokémon...', '¡Rastreando a ' + this.searchQuery + '!', false);

    try {
      const pokemon = await firstValueFrom(
        this.pokemonService.getPokemonByName(this.searchQuery.toLowerCase()).pipe(
          catchError(() => of(null))
        )
      );

      if (pokemon) {
        this.searchedPokemon = pokemon;
        this.isSearchMode = true;
        this.showSuggestions = false;

        // Trackear búsqueda
        const pokemonData = {
          pokemon_id: pokemon.id,
          pokemon_name: pokemon.name,
          pokemon_sprite: pokemon.sprites?.front_default || pokemon.sprites?.other?.['official-artwork']?.front_default,
          pokemon_types: pokemon.types?.map(t => t.type.name) || []
        };

        this.favoritesService.trackPokemonSearch(pokemonData).subscribe({
          error: () => {}
        });
      } else {
        this.error = 'No se encontró el Pokémon. Intenta con otro nombre.';
      }
    } catch (error) {
      this.error = 'Error al buscar el Pokémon';
    } finally {
      this.loading = false;
      this.loadingService.hide();
    }
  }

  // Limpiar búsqueda y volver al modo normal
  clearSearch(): void {
    this.searchQuery = '';
    this.searchedPokemon = null;
    this.searchSuggestions = [];
    this.showSuggestions = false;
    this.isSearchMode = false;
    this.error = null;
  }

  // El botón de error no puede solo ocultar el mensaje: la grilla seguiría vacía.
  // Recarga la generación y página ya seleccionadas; loadPokemon ignora caché vacía.
  async retryLoad(): Promise<void> {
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
    const pokemonToTrack = this.pokemonList.slice(0, 3);

    pokemonToTrack.forEach(pokemon => {
      if (!pokemon) return;

      const pokemonData = {
        pokemon_id: pokemon.id,
        pokemon_name: pokemon.name,
        pokemon_sprite: pokemon.sprites?.front_default || pokemon.sprites?.other?.['official-artwork']?.front_default,
        pokemon_types: pokemon.types?.map(t => t.type.name) || []
      };

      this.favoritesService.trackPokemonSearch(pokemonData).subscribe({
        error: () => {}
      });
    });
  }

  private calculateTotalPages(totalPokemon: number): void {
    this.totalPages = Math.ceil(totalPokemon / this.pokemonPerPage);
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
