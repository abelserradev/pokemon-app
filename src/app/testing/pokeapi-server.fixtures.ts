import {
  HttpTestingController,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture } from '@angular/core/testing';
import { reportFailure, tick } from './dom.fixtures';
import {
  ChainNodeFixture,
  FormFixture,
  POKEAPI,
  PokeApiWorld,
  PokemonFixture,
  SpeciesFixture,
  TypeFixture,
  pokeApiWorld,
  pokemonFixture,
  typeSlots,
  url,
} from './pokeapi.fixtures';

interface Resource {
  id: number;
  name?: string;
}

/**
 * Serves the fixture world over HttpTestingController. Paths look like
 * "pokemon-species/25"; lookups by name are logged under the numeric id.
 */
export class FakePokeApi {
  readonly world: PokeApiWorld = pokeApiWorld();
  requested: string[] = [];

  private readonly held = new Set<string>();
  private readonly waiting: Array<{ path: string; req: TestRequest }> = [];
  private readonly failing = new Set<string>();
  private readonly overrides = new Map<string, object>();

  constructor(private readonly http: HttpTestingController) {}

  pokemon(id: number): PokemonFixture {
    return pick(this.world.pokemon, id);
  }

  species(id: number): SpeciesFixture {
    return pick(this.world.species, id);
  }

  chain(id: number): ChainNodeFixture {
    return pick(this.world.chains, id).chain;
  }

  form(name: string): FormFixture {
    return pick(this.world.forms, name);
  }

  type(slug: string): TypeFixture {
    return pick(this.world.types, slug);
  }

  hold(path: string): void {
    this.held.add(path);
  }

  fail(path: string): void {
    this.failing.add(path);
  }

  heal(path: string): void {
    this.failing.delete(path);
    this.overrides.delete(path);
  }

  override(path: string, body: object): void {
    this.overrides.set(path, body);
  }

  release(path: string): void {
    this.held.delete(path);
    for (const entry of this.waiting.splice(0)) {
      if (entry.path !== path) {
        this.waiting.push(entry);
      } else if (!entry.req.cancelled) {
        this.respond(entry.path, entry.req);
      }
    }
  }

  calls(prefix: string): string[] {
    return this.requested.filter((path) => path.startsWith(prefix));
  }

  /** Answers PokeAPI traffic until nothing new is requested. */
  async settle(fixture: ComponentFixture<unknown>): Promise<void> {
    for (let round = 0; round < 30; round++) {
      fixture.detectChanges();
      if (this.pump()) {
        continue;
      }
      await tick(fixture);
      if (!this.pump()) {
        return;
      }
    }
    reportFailure('PokeAPI traffic did not settle');
  }

  drain(): void {
    [...this.waiting.map((w) => w.req), ...this.http.match(() => true)]
      .filter((req) => !req.cancelled)
      .forEach((req) => req.flush({}, { status: 404, statusText: 'drained' }));
  }

  private pump(): boolean {
    const pending = this.http.match((req) => req.url.startsWith(POKEAPI));
    for (const req of pending) {
      const raw = req.request.urlWithParams
        .slice(POKEAPI.length + 1)
        .replace(/\/$/, '');
      if (/^pokemon\/?\?/.test(raw)) {
        this.answerCatalog(req);
        continue;
      }
      const path = this.canonical(raw);
      this.requested.push(path);
      if (this.held.has(path)) {
        this.waiting.push({ path, req });
      } else if (!req.cancelled) {
        this.respond(path, req);
      }
    }
    return pending.length > 0;
  }

  private answerCatalog(req: TestRequest): void {
    const results = this.world.pokemon.map((p) => ({
      name: p.name,
      url: url('pokemon', p.id),
    }));
    req.flush({ count: 1351, next: null, previous: null, results });
  }

  private collection(kind: string): Resource[] | undefined {
    const map: Record<string, Resource[]> = {
      pokemon: this.world.pokemon,
      'pokemon-species': this.world.species,
      'evolution-chain': this.world.chains,
      'pokemon-form': this.world.forms,
      type: this.world.types,
    };
    return map[kind];
  }

  private lookup(path: string): Resource | undefined {
    const [kind, key] = path.split('/');
    return this.collection(kind)?.find(
      (r) => String(r.id) === key || r.name === key,
    );
  }

  private canonical(path: string): string {
    const [kind] = path.split('/');
    const found = this.lookup(path);
    if (!found) {
      return path;
    }
    return `${kind}/${kind === 'type' ? found.name : found.id}`;
  }

  private respond(path: string, req: TestRequest): void {
    if (this.failing.has(path)) {
      req.flush('boom', { status: 500, statusText: 'Server Error' });
      return;
    }
    const body = this.overrides.get(path) ?? this.lookup(path);
    if (body) {
      req.flush(structuredClone(body));
      return;
    }
    const fallback = this.fallback(path);
    if (fallback) {
      req.flush(fallback);
      return;
    }
    reportFailure(`Unexpected PokeAPI request ${req.request.url}`);
    req.flush('Not Found', { status: 404, statusText: 'Not Found' });
  }

  // Resources outside the curated set stay answerable; budget specs count them.
  private fallback(path: string): object | undefined {
    const [kind, key] = path.split('/');
    const id = Number(key);
    if (kind === 'pokemon' && id > 0) {
      return pokemonFixture(`pokemon-${id}/${id}`);
    }
    const owner = this.world.pokemon.find(
      (p) => p.is_default && (String(p.id) === key || p.name === key),
    );
    if (kind === 'pokemon-form' && owner) {
      return {
        ...structuredClone(this.world.forms[0]),
        id: owner.id,
        name: owner.name,
        form_name: '',
        form_order: 1,
        is_mega: false,
        is_battle_only: false,
        pokemon: { name: owner.name, url: url('pokemon', owner.id) },
        types: typeSlots(owner.types.map((t) => t.type.name).join(' ')),
        form_names: [],
        trigger_conditions: [],
      } satisfies FormFixture;
    }
    return undefined;
  }
}

function pick<T extends Resource>(list: T[], key: number | string): T {
  const found = list.find((r) => r.id === key || r.name === key);
  if (!found) {
    throw new Error(`No fixture for ${key}`);
  }
  return found;
}
