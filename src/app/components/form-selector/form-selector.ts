import { TitleCasePipe } from '@angular/common';
import { Component, Input, OnChanges, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  Observable,
  catchError,
  map,
  of,
  shareReplay,
  switchMap,
  throwError,
  using,
} from 'rxjs';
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
  FormOption,
  describeTriggers,
  isAlternateForm,
  listForms,
} from '../../shared/pokemon-forms';

interface FormPanel {
  conditions: string[];
  noConditions: string;
  abilities: Array<{ name: string; hidden: boolean }>;
}

interface FormSelection {
  options: FormOption[];
  panel: FormPanel | null;
}

@Component({
  selector: 'app-form-selector',
  standalone: true,
  imports: [RouterLink, TitleCasePipe],
  templateUrl: './form-selector.html',
  styleUrls: ['../detail-block.scss', './form-selector.scss'],
})
export class FormSelectorComponent implements OnChanges {
  @Input({ required: true }) pokemon!: Pokemon;

  private readonly resources = inject(PokeapiResourceService);
  readonly block = createBlockLoader(() => this.load(this.pokemon), {
    ready: 'Formas cargadas.',
    empty: 'Este Pokémon no tiene formas mega, Gigamax ni regionales.',
  });

  ngOnChanges(): void {
    this.block.reload();
  }

  private load(pokemon: Pokemon): Observable<BlockState<FormSelection>> {
    if (!pokemon.species) {
      return emptyBlock();
    }
    const speciesId = resourceId(pokemon.species.url);
    const species$ = this.resources.getSpecies(speciesId ?? 0);
    // The outcome is memoized as a value because shareReplay forgets errors.
    const conditions$ = this.conditionsOf(pokemon).pipe(
      map((conditions) => of(conditions)),
      catchError((err: unknown) => of(throwError(() => err))),
      shareReplay({ bufferSize: 1, refCount: false }),
      switchMap((outcome) => outcome),
    );
    const selection$ = species$.pipe(
      switchMap((species) => {
        const options = listForms(species);
        if (!options.length) {
          return emptyBlock();
        }
        const active = options.find((option) => option.id === pokemon.id);
        if (!active || active.kind === 'base') {
          return of(readyBlock<FormSelection>({ options, panel: null }));
        }
        return conditions$.pipe(
          map((conditions) =>
            readyBlock<FormSelection>({
              options,
              panel: {
                conditions,
                noConditions:
                  active.kind === 'regional'
                    ? 'Forma regional permanente; no requiere activación.'
                    : 'PokeAPI no registra una condición de activación.',
                abilities: abilitiesOf(pokemon),
              },
            }),
          ),
        );
      }),
    );

    const canPrefetch =
      speciesId !== null &&
      pokemon.is_default !== true &&
      isAlternateForm(pokemon.species.name, pokemon.name ?? '');
    if (!canPrefetch) {
      return selection$;
    }
    // Starts the form request alongside the species. Its outcome, failure
    // included, is only read if the species confirms this form is in scope.
    return using(
      () => conditions$.subscribe({ error: () => undefined }),
      () => selection$,
    );
  }

  // Only the open form is fetched; the options themselves come from the species.
  private conditionsOf(pokemon: Pokemon): Observable<string[]> {
    const form = Array.isArray(pokemon.forms) ? pokemon.forms[0] : undefined;
    if (!form) {
      return of([]);
    }
    return this.resources
      .getForm(resourceId(form.url) ?? 0)
      .pipe(map(({ triggers }) => describeTriggers(triggers)));
  }
}

function abilitiesOf(pokemon: Pokemon): FormPanel['abilities'] {
  const abilities = Array.isArray(pokemon.abilities) ? pokemon.abilities : [];
  return abilities
    .filter((entry) => !!entry?.ability?.name)
    .map((entry) => ({
      name: entry.ability.name,
      hidden: entry.is_hidden === true,
    }));
}
