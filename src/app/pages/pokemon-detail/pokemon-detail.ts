import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule, TitleCasePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable, catchError, map, of, switchMap } from 'rxjs';
import { PokemonService, Pokemon } from '../../services/pokemon.service';
import { resolveDetailArtwork } from '../../shared/pokemon-artwork';

const STAT_LABELS: Record<string, string> = {
  hp: 'HP',
  attack: 'Ataque',
  defense: 'Defensa',
  'special-attack': 'Ataque Especial',
  'special-defense': 'Defensa Especial',
  speed: 'Velocidad'
};

interface DetailLoad {
  pokemon: Pokemon | null;
  error: string | null;
}

@Component({
  selector: 'app-pokemon-detail',
  standalone: true,
  imports: [CommonModule, TitleCasePipe, RouterLink],
  templateUrl: './pokemon-detail.html',
  styleUrl: './pokemon-detail.scss'
})
export class PokemonDetail implements OnInit {
  private readonly destroyRef = inject(DestroyRef);

  pokemon: Pokemon | null = null;
  loading = false;
  error: string | null = null;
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
        switchMap((params) => this.loadDetail(params.get('id')))
      )
      .subscribe((loaded) => {
        this.loading = false;
        this.pokemon = loaded.pokemon;
        this.error = loaded.error;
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

  private loadDetail(rawId: string | null): Observable<DetailLoad> {
    this.shiny = false;
    this.pokemon = null;
    this.error = null;

    const id = Number(rawId);
    if (!rawId || !Number.isInteger(id) || id < 1) {
      this.loading = false;
      return of({ pokemon: null, error: 'No se encontró este Pokémon.' });
    }

    this.loading = true;
    return this.pokemonService.getPokemonById(id).pipe(
      map((pokemon) => ({ pokemon, error: null })),
      // S5k asks for a visible miss; a failed fetch uses the same empty state.
      catchError(() => of({ pokemon: null, error: 'No se encontró este Pokémon.' }))
    );
  }
}
