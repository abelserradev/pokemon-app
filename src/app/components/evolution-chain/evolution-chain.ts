import { NgTemplateOutlet } from '@angular/common';
import { Component, Input, OnChanges, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Observable, forkJoin, map, of, switchMap } from 'rxjs';
import {
  createBlockLoader,
  emptyBlock,
  readyBlock,
} from '../../shared/block-loader';
import { BlockState } from '../../models/pokeapi-extra.model';
import { Pokemon } from '../../models/pokemon.model';
import {
  PokeapiResourceService,
  resourceId,
} from '../../services/pokeapi-resource.service';
import {
  EvolutionNode,
  buildEvolutionTree,
  pendingFormIds,
  resolveEvolutionIds,
} from '../../shared/evolution-chain';

const ARTWORK_BASE =
  'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork';

interface EvolutionView {
  root: EvolutionNode;
  /** Straight lines fit in one row; branching trees stack their stages. */
  linear: boolean;
}

@Component({
  selector: 'app-evolution-chain',
  standalone: true,
  imports: [RouterLink, NgTemplateOutlet],
  templateUrl: './evolution-chain.html',
  styleUrls: ['../detail-block.scss', './evolution-chain.scss'],
})
export class EvolutionChainComponent implements OnChanges {
  @Input({ required: true }) pokemon!: Pokemon;

  private readonly resources = inject(PokeapiResourceService);
  readonly block = createBlockLoader(() => this.load(this.pokemon), {
    ready: 'Evolución cargada.',
    empty: 'Este Pokémon no tiene evoluciones.',
  });

  ngOnChanges(): void {
    this.block.reload();
  }

  artwork(id: number | null): string {
    return `${ARTWORK_BASE}/${id}.png`;
  }

  private load(pokemon: Pokemon): Observable<BlockState<EvolutionView>> {
    if (!pokemon.species) {
      return emptyBlock();
    }
    return this.resources.getSpecies(resourceId(pokemon.species.url) ?? 0).pipe(
      switchMap((species) => {
        if (species.evolutionChainId === null) {
          return emptyBlock();
        }
        return this.resources.getEvolutionChain(species.evolutionChainId).pipe(
          switchMap(({ chain }) => {
            const result = buildEvolutionTree(chain, {
              pokemonId: pokemon.id,
              pokemonName: pokemon.name,
              speciesId: species.id,
            });
            if (result.kind === 'regional-only') {
              return emptyBlock('Solo evoluciona su forma regional.');
            }
            return result.kind === 'tree'
              ? this.resolve(result.root)
              : emptyBlock();
          }),
        );
      }),
    );
  }

  private resolve(root: EvolutionNode): Observable<BlockState<EvolutionView>> {
    const formIds = pendingFormIds(root);
    const forms$ = formIds.length
      ? forkJoin(formIds.map((id) => this.resources.getForm(id)))
      : of([]);
    return forms$.pipe(
      map((forms) => {
        const resolved = resolveEvolutionIds(
          root,
          new Map(forms.map((form) => [form.id, form.pokemon.id])),
        );
        return readyBlock({ root: resolved, linear: isLinear(resolved) });
      }),
    );
  }
}

function isLinear(node: EvolutionNode): boolean {
  return node.children.length <= 1 && node.children.every(isLinear);
}
