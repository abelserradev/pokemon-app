import { Component, Input, OnChanges, inject } from '@angular/core';
import { Observable, forkJoin, map } from 'rxjs';
import {
  createBlockLoader,
  emptyBlock,
  readyBlock,
} from '../../shared/block-loader';
import { BlockState } from '../../models/pokeapi-extra.model';
import { PokemonTypeService } from '../../services/pokemon-type.service';
import {
  Matchup,
  TypeMatchups,
  computeMatchups,
  defendingTypes,
  formatMultiplier,
} from '../../shared/type-matchups';

interface MatchupGroup {
  key: keyof TypeMatchups;
  title: string;
  items: Matchup[];
}

const GROUPS: Array<Omit<MatchupGroup, 'items'>> = [
  { key: 'weak', title: 'Debilidades' },
  { key: 'resist', title: 'Resistencias' },
  { key: 'immune', title: 'Inmunidades' },
];

@Component({
  selector: 'app-type-matchups',
  standalone: true,
  templateUrl: './type-matchups.html',
  styleUrls: ['../detail-block.scss', './type-matchups.scss'],
})
export class TypeMatchupsComponent implements OnChanges {
  @Input({ required: true }) types: string[] = [];

  private readonly typeService = inject(PokemonTypeService);
  readonly block = createBlockLoader(() => this.load(), {
    ready: 'Debilidades y resistencias cargadas.',
    empty: 'No hay datos de tipos para este Pokémon.',
  });
  readonly formatMultiplier = formatMultiplier;

  ngOnChanges(): void {
    this.block.reload();
  }

  private load(): Observable<BlockState<MatchupGroup[]>> {
    const defenders = defendingTypes(this.types ?? []);
    if (!defenders.length) {
      return emptyBlock();
    }
    // forkJoin fails as a whole: one missing type would give wrong multipliers.
    return forkJoin(
      defenders.map((slug) => this.typeService.getType(slug)),
    ).pipe(
      map((loaded) => {
        const incomplete = loaded.find((type) => !type.hasDamageRelations);
        if (incomplete) {
          throw new Error(`Missing damage relations for ${incomplete.slug}`);
        }
        const matchups = computeMatchups(loaded);
        return readyBlock(
          GROUPS.map((group) => ({ ...group, items: matchups[group.key] })),
        );
      }),
    );
  }
}
