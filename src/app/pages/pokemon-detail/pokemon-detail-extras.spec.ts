import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import {
  all,
  atViewport,
  byId,
  contrast,
  expectDecorativeImage,
  find,
  follows,
  labelledBy,
  overflowing,
  query,
  resetBrowserState,
  spacedText,
  testProviders,
  text,
} from '../../testing/dom.fixtures';
import { FakePokeApi } from '../../testing/pokeapi-server.fixtures';
import {
  EvolutionDetailFixture,
  artwork,
  chainNode,
  evolutionDetail,
  ref,
  typeRef,
  typeSlots,
} from '../../testing/pokeapi.fixtures';

type Block = 'forms' | 'matchups' | 'evolution';

const BLOCKS: Record<
  Block,
  { title: string; loading: string; error: string; empty: string; path: string }
> = {
  // `path` is a request that only this block needs on /pokemon/10034.
  forms: {
    title: 'Formas',
    loading: 'Cargando formas…',
    error: 'No se pudieron cargar las formas.',
    empty: 'Este Pokémon no tiene formas mega, Gigamax ni regionales.',
    path: 'pokemon-form/10134',
  },
  matchups: {
    title: 'Debilidades y resistencias',
    loading: 'Cargando debilidades…',
    error: 'No se pudieron cargar las debilidades.',
    empty: 'No hay datos de tipos para este Pokémon.',
    path: 'type/dragon',
  },
  evolution: {
    title: 'Evolución',
    loading: 'Cargando evolución…',
    error: 'No se pudo cargar la evolución.',
    empty: 'Este Pokémon no tiene evoluciones.',
    path: 'evolution-chain/2',
  },
};
const BLOCK_NAMES = Object.keys(BLOCKS) as Block[];
const others = (block: Block): Block[] =>
  BLOCK_NAMES.filter((name) => name !== block);

describe('PokemonDetail S9-S11 extra blocks', () => {
  let api: FakePokeApi;
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    resetBrowserState();
    await TestBed.configureTestingModule({
      providers: testProviders(routes),
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    api = new FakePokeApi(http);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    api.drain();
    http.verify();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  describe('shared block behaviour', () => {
    it('C.1: blocks follow the base sheet in order, each labelled by its h2', async () => {
      api.hold('pokemon/10103');
      await open(10103);
      expect(all(root(), '[data-testid$="-block"]').length).toBe(0);

      api.release('pokemon/10103');
      await settle();

      let previous = find(root(), 'article.detail-sheet');
      for (const name of BLOCK_NAMES) {
        const section = find(
          root(),
          `.pokemon-detail-page ${byId(`${name}-block`, 'section')}`,
        );
        const heading = labelledBy(section);
        expect(heading?.tagName).withContext(name).toBe('H2');
        expect(section.contains(heading)).withContext(name).toBeTrue();
        expect(text(heading)).toBe(BLOCKS[name].title);
        expect(follows(previous, section)).withContext(name).toBeTrue();
        expect(all(section, '.type-badge').length).toBe(0);
        previous = section;
      }
      expect(all(root(), 'h1').length).toBe(1);
    });

    for (const name of BLOCK_NAMES) {
      it(`C.1: a pending ${name} block does not hold back the rest`, async () => {
        api.hold(BLOCKS[name].path);
        await open(10034);

        const loading = find(block(name), byId(`${name}-loading`));
        expect(loading.getAttribute('role')).toBe('status');
        expect(text(loading)).toBe(BLOCKS[name].loading);
        expectOthersReady(name);

        api.release(BLOCKS[name].path);
        await settle();
        expectReady(name);
        expect(query(root(), byId(`${name}-loading`))).toBeNull();
      });

      it(`C.2: retrying ${name} repeats only its failed request`, async () => {
        api.fail(BLOCKS[name].path);
        await open(10034);
        expectError(name);
        expectOthersReady(name);

        api.heal(BLOCKS[name].path);
        api.requested = [];
        await retry(name);

        expectReady(name);
        expect(api.requested).toContain(BLOCKS[name].path);
        const foreign = others(name).map((other) => BLOCKS[other].path);
        expect(api.requested.filter((p) => foreign.includes(p))).toEqual([]);
        expect(api.calls('pokemon/')).toEqual([]);
        expect(api.calls('pokemon-species/')).toEqual([]);
      });
    }

    it('C.3: late responses of the previous id are discarded', async () => {
      const late = ['evolution-chain/2', 'type/dragon', 'pokemon-form/10134'];
      late.forEach((path) => api.hold(path));
      await open(10034);
      expect(api.requested).toEqual(jasmine.arrayContaining(late));

      await open(37);
      late.forEach((path) => api.release(path));
      await settle();

      expect(nodeIds()).toEqual([37, 38]);
      expect(formIds()).toEqual([37, 10103]);
      expect(matchups('weak')).toEqual(['water:2', 'rock:2', 'ground:2']);
    });

    it('C.3: a late species response of the previous id is discarded', async () => {
      api.hold('pokemon-species/25');
      await open(25);
      expect(api.calls('pokemon-species/')).toEqual(['pokemon-species/25']);

      await open(52);
      api.release('pokemon-species/25');
      await settle();

      expect(nodeIds()).toEqual([52, 53]);
      expect(formIds()).toEqual([52, 10107, 10161, 10200]);
    });

    it('C.4: the species is requested once for forms and evolution', async () => {
      await open(25);
      expectReady('forms');
      expectReady('evolution');
      expect(api.calls('pokemon-species/')).toEqual(['pokemon-species/25']);
    });

    it('C.4: URLs are rebuilt on PokeAPI from the numeric id', async () => {
      const foreign = (u: string): string =>
        u.replace('https://pokeapi.co', 'https://mirror.example');
      const species = api.pokemon(25).species!;
      species.url = foreign(species.url);
      const chain = api.species(25).evolution_chain!;
      chain.url = foreign(chain.url);

      await open(25);

      expect(nodeIds()).toEqual([172, 25, 26]);
      expect(http.match(() => true).map((r) => r.request.url)).toEqual([]);
    });

    it('C.1: malformed responses end in an error or empty state', async () => {
      api.override('pokemon-species/25', {});
      api.override('type/electric', {});
      await open(25);

      expect(text(query(root(), 'h1'))).toBe('Pikachu');
      for (const name of BLOCK_NAMES) {
        const state = query(
          root(),
          `${byId(`${name}-error`)}, ${byId(`${name}-empty`)}`,
        );
        expect(state).withContext(name).not.toBeNull();
      }
    });

    it('C.5: block text is readable and controls are at least 44 px tall', async () => {
      await open(10103);
      for (const name of BLOCK_NAMES) {
        expect(contrast(find(block(name), 'h2')))
          .withContext(name)
          .toBeGreaterThanOrEqual(4.5);
      }
      for (const id of ['evolution-name', 'evolution-condition', 'matchup']) {
        expect(contrast(find(root(), byId(id))))
          .withContext(id)
          .toBeGreaterThanOrEqual(4.5);
      }
      const controls = all(
        root(),
        `${byId('evolution-link')}, ${byId('form-option')}`,
      );
      expect(controls.length).toBe(4);
      for (const control of controls) {
        expect(control.getBoundingClientRect().height)
          .withContext(text(control))
          .toBeGreaterThanOrEqual(43.5);
      }
    });

    it('C.5: a branching chain fits in 390 px', async () => {
      await open(133);
      expectReady('evolution');
      atViewport(root(), 390, (copy) => {
        for (const name of BLOCK_NAMES) {
          expect(overflowing(find(copy, byId(`${name}-block`))))
            .withContext(name)
            .toEqual([]);
        }
      });
    });
  });

  describe('S9 evolution', () => {
    it('S9.1: shows the base line with conditions and the current species', async () => {
      await open(25);

      expect(nodeIds()).toEqual([172, 25, 26]);
      expect(nodeNames()).toEqual(['Pichu', 'Pikachu', 'Raichu']);
      expect(conditions()).toEqual([
        null,
        'Subir de nivel, amistad alta',
        'Usar Piedra Trueno',
      ]);
      expect(currentNode()).toEqual([25]);
      expect(query(node(172), `ul ${byId('evolution-node', 'li')}`)).toBe(
        node(25),
      );
      expect(text(block('evolution'))).not.toContain('Alola');
    });

    it('S9.1: nodes link to the detail and use lazy artwork without extra requests', async () => {
      await open(25);

      expect(nodeIds()).toEqual([172, 25, 26]);
      for (const id of [172, 25, 26]) {
        expect(link(id).getAttribute('href')).toBe(`/pokemon/${id}`);
        expectDecorativeImage(find(node(id), 'img'), artwork(id));
      }
      expect(api.calls('pokemon/')).toEqual(['pokemon/25']);
      expect(api.calls('pokemon-form/')).toEqual([]);
    });

    it('S9.2: an Alolan Raichu keeps its base ancestors', async () => {
      await open(10100);
      expect(nodeIds()).toEqual([172, 25, 10100]);
      expect(nodeNames()).toEqual(['Pichu', 'Pikachu', 'Raichu de Alola']);
      expect(condition(10100)).toBe('Usar Piedra Trueno, en Alola');
      expect(currentNode()).toEqual([10100]);
    });

    it('S9.3: Eevee shows eight branches using only default details', async () => {
      await open(133);

      expect(nodeIds()[0]).toBe(133);
      expect(
        nodeIds()
          .slice(1)
          .sort((a, b) => a - b),
      ).toEqual([134, 135, 136, 196, 197, 470, 471, 700]);
      expect(condition(470)).toBe('Usar Piedra Hoja');
      expect(condition(471)).toBe('Usar Piedra Hielo');
      expect(condition(196)).toBe('Subir de nivel, amistad alta, de día');
      expect(condition(197)).toBe('Subir de nivel, amistad alta, de noche');
      expect(condition(700)).toBe(
        'Subir de nivel, amistad alta, conociendo un movimiento de tipo Hada',
      );
      expect(text(block('evolution'))).not.toMatch(/forest|route|roca/i);
    });

    it('S9.4: Alolan Vulpix shows the Alolan line', async () => {
      await open(10103);
      expect(nodeIds()).toEqual([10103, 10104]);
      expect(nodeNames()).toEqual(['Vulpix de Alola', 'Ninetales de Alola']);
      expect(condition(10104)).toBe('Usar Piedra Hielo');
      expect(currentNode()).toEqual([10103]);
    });

    it('S9.4: Vulpix shows the base line', async () => {
      await open(37);
      expect(nodeIds()).toEqual([37, 38]);
      expect(condition(38)).toBe('Usar Piedra Fuego');
    });

    it('S9.5: Meowth only leads to Persian', async () => {
      await open(52);
      expect(nodeIds()).toEqual([52, 53]);
      expect(condition(53)).toBe('Nivel 28');
    });

    it('S9.5: Galarian Meowth and Perrserker share the same line', async () => {
      for (const id of [10161, 863]) {
        await open(id);
        expect(nodeIds()).toEqual([10161, 863]);
        expect(nodeNames()).toEqual(['Meowth de Galar', 'Perrserker']);
        expect(currentNode()).toEqual([id]);
      }
    });

    it('S9.6: Mr. Rime goes through Galarian Mr. Mime', async () => {
      await open(866);
      expect(nodeIds()).toEqual([439, 10168, 866]);
      expect(nodeNames()).toEqual(['Mime-jr', 'Mr-mime de Galar', 'Mr-rime']);
      expect(condition(10168)).toBe(
        'Subir de nivel, conociendo Mimic, en Galar',
      );
      expect(condition(866)).toBe('Nivel 42');
    });

    it('S9.6: Mr. Mime does not lead to Mr. Rime', async () => {
      await open(122);
      expect(nodeIds()).toEqual([439, 122]);
      expect(condition(122)).toBe('Subir de nivel, conociendo Mimic');
    });

    it('S9.7: several default details collapse into the main form', async () => {
      // Reordered so that API order alone would pick the midnight form.
      api.chain(383).evolves_to[0].evolution_details.reverse();
      await open(744);
      expect(nodeIds()).toEqual([744, 745]);
      expect(condition(745)).toBe('Nivel 25, de día');
    });

    it('S9.7: white-striped Basculin counts as its own line', async () => {
      await open(10247);
      expect(nodeIds()).toEqual([10247, 902]);
      expect(nodeNames()).toEqual(['Basculin raya blanca', 'Basculegion']);
      expect(condition(902)).toBe(
        'Recibir 294 de daño de retroceso, solo macho',
      );
    });

    it('S9.8: a mega shows the base line and marks its species', async () => {
      await open(10034);
      expect(nodeIds()).toEqual([4, 5, 6]);
      expect(currentNode()).toEqual([6]);
    });

    it('S9.9: a single-node chain or a missing chain is empty', async () => {
      await open(150);
      expectEmpty('evolution');

      api.species(25).evolution_chain = null;
      await open(25);
      expectEmpty('evolution');
      expect(api.calls('evolution-chain/')).toEqual(['evolution-chain/77']);
    });

    it('S9.9: Corsola explains that only its regional form evolves', async () => {
      await open(222);
      expectEmpty('evolution', 'Solo evoluciona su forma regional.');
    });

    it('S9.9: without species, evolution and forms are empty and request nothing', async () => {
      const pikachu = api.pokemon(25);
      delete pikachu.species;
      delete pikachu.forms;
      delete pikachu.is_default;

      await open(25);

      expectEmpty('evolution');
      expectEmpty('forms');
      expect(api.requested).toEqual(['pokemon/25', 'type/electric']);
    });

    it('S9.10: without default details the available ones are used', async () => {
      for (const child of api.chain(47).evolves_to) {
        child.evolution_details[0].is_default = false;
      }
      await open(236);
      expect(condition(106)).toBe('Nivel 20, Ataque mayor que Defensa');
      expect(condition(107)).toBe('Nivel 20, Ataque menor que Defensa');
      expect(condition(237)).toBe('Nivel 20, Ataque igual a Defensa');
    });

    it('S9.10: less common triggers and modifiers are described', async () => {
      await open(61);
      expect(condition(186)).toBe('Intercambio, llevando Roca del Rey');
      await open(291);
      expect(condition(292)).toBe('Espacio libre en el equipo y una Poké Ball');
      await open(687);
      expect(condition(687)).toBe('Nivel 30, con la consola boca abajo');
      await open(935);
      expect(condition(936)).toBe('Usar Auspicious armor');
      await open(979);
      expect(condition(979)).toBe('Usar Rage fist 20 veces');
    });

    it('S9.10: remaining triggers follow the wording table', async () => {
      const trigger = (name: string) => ref('evolution-trigger', `${name}/99`);
      const cases: Array<[Partial<EvolutionDetailFixture>, string]> = [
        [
          { trigger: trigger('in-battle-level-up'), min_level: 30 },
          'Nivel 30 en combate',
        ],
        [{ trigger: trigger('spin') }, 'Girar'],
        [
          { trigger: trigger('take-damage'), min_damage_taken: 49 },
          'Recibir 49 de daño',
        ],
        [{ trigger: trigger('mystery-trigger') }, 'Condición especial'],
        [
          {
            trigger: trigger('trade'),
            min_level: 20,
            trade_species: ref('pokemon-species', 'shelmet/616'),
          },
          'Intercambio, nivel 20, por Shelmet',
        ],
        [
          {
            min_level: 50,
            gender: 1,
            party_type: typeRef('dark'),
            needs_overworld_rain: true,
            min_steps: 1000,
            allowed_natures: [ref('nature', 'hardy/1')],
          },
          'Nivel 50, solo hembra, con un Pokémon de tipo Siniestro en el equipo, con lluvia, tras 1000 pasos',
        ],
      ];
      api.chain(47).evolves_to = cases.map(([fields], i) =>
        chainNode(`child${i}/${300 + i}`, [evolutionDetail(fields)]),
      );

      await open(236);

      cases.forEach(([, expected], i) =>
        expect(condition(300 + i)).toBe(expected),
      );
    });

    it('S9.11: links never use a pokemon-form id', async () => {
      await open(10103);
      expect(link(10104).getAttribute('href')).toBe('/pokemon/10104');
      expect(own(node(10104), 'img')?.getAttribute('src')).toBe(artwork(10104));
      expect(
        query(root(), 'a[href="/pokemon/10205"], a[href="/pokemon/10206"]'),
      ).toBeNull();
    });

    it('S9.11: failing to resolve a regional form is an error', async () => {
      api.fail('pokemon-form/10206');
      await open(10103);
      expectError('evolution');
      expectReady('forms');
    });

    it('S9.12: clicking an evolution link opens that detail', async () => {
      await open(25);
      await click(link(26));
      expect(TestBed.inject(Router).url).toBe('/pokemon/26');
      expect(text(query(root(), 'h1'))).toBe('Raichu');
      expect(currentNode()).toEqual([26]);
      expect(api.calls('evolution-chain/')).toEqual(['evolution-chain/10']);
    });
  });

  describe('S10 matchups', () => {
    it('S10.1: fire weaknesses, resistances and empty immunities', async () => {
      await open(4);

      expect(text(find(group('weak'), 'h3'))).toBe('Debilidades');
      expect(text(find(group('resist'), 'h3'))).toBe('Resistencias');
      expect(text(find(group('immune'), 'h3'))).toBe('Inmunidades');
      expect(matchups('weak')).toEqual(['water:2', 'rock:2', 'ground:2']);
      expect(matchups('resist')).toEqual([
        'steel:0.5',
        'bug:0.5',
        'fire:0.5',
        'fairy:0.5',
        'ice:0.5',
        'grass:0.5',
      ]);
      expect(matchups('immune')).toEqual([]);
      expect(text(find(group('immune'), byId('matchups-none')))).toBe(
        'Ninguna',
      );
      expect(text(find(root(), byId('matchups-note', 'p')))).toBe(
        'Calculado solo con los tipos; no considera habilidades.',
      );
    });

    it('S10.2: fire/flying multiplies both types and hides neutral ones', async () => {
      await open(6);
      expect(matchups('weak')).toEqual(['rock:4', 'water:2', 'electric:2']);
      expect(matchups('resist')).toEqual([
        'bug:0.25',
        'grass:0.25',
        'steel:0.5',
        'fire:0.5',
        'fairy:0.5',
        'fighting:0.5',
      ]);
      expect(matchups('immune')).toEqual(['ground:0']);
    });

    it('S10.3: immunity wins over a weakness', async () => {
      await open(10239);
      expect(matchups('immune')).toEqual(['ghost:0', 'fighting:0', 'normal:0']);
      expect(matchups('weak')).toEqual(['dark:2']);
    });

    it('S10.4: ties follow Spanish alphabetical order', async () => {
      // Acero, Hielo, Planta and Siniestro sort differently from their slugs.
      api.pokemon(4).types = typeSlots('grass');
      api.type('grass').damage_relations!.double_damage_from = [
        'dark',
        'grass',
        'ice',
        'steel',
        'electric',
      ].map(typeRef);
      await open(4);
      expect(matchups('weak')).toEqual([
        'steel:2',
        'electric:2',
        'ice:2',
        'grass:2',
        'dark:2',
      ]);
    });

    it('S10.4: unknown attackers and repeated defenders are ignored', async () => {
      api.pokemon(4).types = typeSlots('fire fire');
      api
        .type('fire')
        .damage_relations!.double_damage_from.push(typeRef('stellar'));
      await open(4);
      expect(matchups('weak')).toEqual(['water:2', 'rock:2', 'ground:2']);
    });

    it('S10.5: at most two types are requested and reused across details', async () => {
      await open(6);
      expect(api.calls('type/').sort()).toEqual(['type/fire', 'type/flying']);
      await open(4);
      expect(matchups('weak')).toEqual(['water:2', 'rock:2', 'ground:2']);
      expect(api.calls('type/').length).toBe(2);
    });

    it('S10.6: no known types is empty without requests', async () => {
      api.pokemon(4).types = typeSlots('stellar');
      await open(4);
      expectEmpty('matchups');
      expect(api.calls('type/')).toEqual([]);
    });

    it('S10.6: one failed type shows an error and no partial result', async () => {
      api.fail('type/flying');
      await open(6);
      expectError('matchups');
      expect(all(root(), byId('matchup')).length).toBe(0);

      api.heal('type/flying');
      api.requested = [];
      await retry('matchups');
      expect(api.requested).toEqual(['type/flying']);
      expect(matchups('immune')).toEqual(['ground:0']);
    });

    it('S10.6: missing damage relations are an error that can be retried', async () => {
      const { damage_relations, ...partial } = api.type('fire');
      api.override('type/fire', partial);
      await open(4);
      expectError('matchups');

      api.heal('type/fire');
      await retry('matchups');
      expect(matchups('weak').length).toBe(
        damage_relations!.double_damage_from.length,
      );
    });

    it('S10.7: label and multiplier are written as text', async () => {
      await open(6);
      const expected: Record<string, string> = {
        rock: 'Roca ×4',
        water: 'Agua ×2',
        bug: 'Bicho ×0,25',
        steel: 'Acero ×0,5',
        ground: 'Tierra ×0',
      };
      for (const [slug, label] of Object.entries(expected)) {
        const item = find(
          root(),
          `${byId('matchup', 'li')}[data-type="${slug}"]`,
        );
        expect(spacedText(item)).toContain(label);
      }
    });
  });

  describe('S11 forms', () => {
    it('S11.1: lists in-scope forms, base first, without fetching forms', async () => {
      // The default variety moves last to prove the base is pinned first.
      const varieties = api.species(52).varieties;
      varieties.push(varieties.shift()!);
      await open(52);

      expect(formOptions()).toEqual([
        'base 52 Forma base',
        'regional 10107 Forma de Alola',
        'regional 10161 Forma de Galar',
        'gmax 10200 Gigamax',
      ]);
      expect(currentForm()).toEqual([52]);
      expect(query(root(), byId('form-panel'))).toBeNull();
      expect(api.calls('pokemon-form/')).toEqual([]);
    });

    it('S11.2: choosing Mega X opens that form with its condition and ability', async () => {
      await open(150);
      expect(formOptions()).toEqual([
        'base 150 Forma base',
        'mega 10043 Mega X',
        'mega 10044 Mega Y',
      ]);

      await click(
        find(root(), `${byId('form-option', 'a')}[href="/pokemon/10043"]`),
      );

      expect(TestBed.inject(Router).url).toBe('/pokemon/10043');
      expect(currentForm()).toEqual([10043]);
      const headings = all(panel(), 'h3').map(text);
      expect(headings).toContain('Condición de activación');
      expect(headings).toContain('Habilidades de esta forma');
      expect(formConditions()).toEqual(['Llevar equipado: Mewtwonite X']);
      expect(formAbilities()).toEqual(['Steadfast']);
      expect(api.calls('pokemon-form/')).toEqual(['pokemon-form/10143']);
    });

    it('S11.3: a Gigamax form asks for the Gigamax factor', async () => {
      await open(10200);
      expect(formConditions()).toEqual(['Tener el factor Gigamax']);
    });

    it('S11.4: a regional form is permanent and marks its hidden ability', async () => {
      await open(10103);
      expect(text(find(panel(), byId('form-conditions-empty')))).toBe(
        'Forma regional permanente; no requiere activación.',
      );
      const abilities = formAbilities();
      expect(abilities.length).toBe(2);
      expect(abilities[0]).toBe('Snow-cloak');
      expect(abilities[1]).toMatch(/^Snow-warning\s*Oculta$/);
    });

    it('S11.5: base form, duplicates and unknown triggers', async () => {
      const form = api.form('darmanitan-galar-zen');
      form.trigger_conditions.push(
        structuredClone(form.trigger_conditions[0]),
        { trigger: 'move', name: 'relic-song' },
        { trigger: 'held-item', name: 'fire-stone' },
        { trigger: 'lunar-eclipse' },
      );
      await open(10178);
      expect(formConditions()).toEqual([
        'Habilidad: Zen Mode (desde Darmanitan Galar Standard)',
        'Conocer el movimiento: Relic Song',
        'Llevar equipado: Piedra Fuego',
        'Condición especial: Lunar Eclipse',
      ]);
    });

    it('S11.6: a mega without abilities says so', async () => {
      await open(10312);
      expect(formConditions()).toEqual(['Llevar equipado: Darkranite']);
      expect(text(find(panel(), byId('form-abilities-empty')))).toBe(
        'PokeAPI no registra habilidades para esta forma.',
      );
    });

    it('S11.6: a mega without conditions or forms says so', async () => {
      const missing = 'PokeAPI no registra una condición de activación.';
      await open(10079);
      expect(text(find(panel(), byId('form-conditions-empty')))).toBe(missing);

      delete api.pokemon(10043).forms;
      await open(10043);
      expect(text(find(panel(), byId('form-conditions-empty')))).toBe(missing);
      expect(api.calls('pokemon-form/')).toEqual(['pokemon-form/10181']);
    });

    it('S11.7: totem, cap and primal varieties are left out', async () => {
      await open(20);
      expect(formIds()).toEqual([20, 10092]);
      await open(25);
      expect(formIds()).toEqual([25, 10199]);
      await open(382);
      expectEmpty('forms');
    });

    it('S11.7: an out-of-scope form shows the selector with nothing marked', async () => {
      await open(10099);
      expect(formIds()).toEqual([25, 10199]);
      expect(currentForm()).toEqual([]);
      expect(query(root(), byId('form-panel'))).toBeNull();
    });

    it('S11.7: variants of the same kind get distinct labels', async () => {
      await open(128);
      expect(formOptions()).toEqual([
        'base 128 Forma base',
        'regional 10250 Forma de Paldea (variedad combatiente)',
        'regional 10251 Forma de Paldea (variedad ardiente)',
        'regional 10252 Forma de Paldea (variedad acuática)',
      ]);

      await open(10178);
      expect(formOptions()).toEqual([
        'base 555 Forma base',
        'regional 10177 Forma de Galar',
        'regional 10178 Forma de Galar (modo Daruma)',
      ]);

      await open(10219);
      expect(formOptions()).toEqual([
        'base 849 Forma base',
        'gmax 10219 Gigamax (Amped)',
        'gmax 10228 Gigamax (Low Key)',
      ]);
    });

    it('S11.8: a species without in-scope varieties is empty', async () => {
      await open(744);
      expectEmpty('forms');
    });

    it('S11.9: a failed species request can be retried', async () => {
      api.fail('pokemon-species/52');
      await open(52);
      expectError('forms');
      expectError('evolution');
      expectReady('matchups');

      api.heal('pokemon-species/52');
      await retry('forms');
      expect(formIds()).toEqual([52, 10107, 10161, 10200]);
    });
  });

  function root(): HTMLElement {
    return harness.routeNativeElement as HTMLElement;
  }

  function settle(): Promise<void> {
    return api.settle(harness.fixture);
  }

  async function open(id: number): Promise<void> {
    await harness.navigateByUrl(`/pokemon/${id}`);
    await settle();
  }

  async function click(target: HTMLElement): Promise<void> {
    target.click();
    await settle();
  }

  function block(name: Block): HTMLElement {
    return find(root(), byId(`${name}-block`, 'section'));
  }

  function expectReady(name: Block): void {
    expect(query(root(), byId(`${name}-content`)))
      .withContext(`${name} content`)
      .not.toBeNull();
  }

  function expectOthersReady(name: Block): void {
    expect(query(root(), 'article.detail-sheet')).not.toBeNull();
    others(name).forEach(expectReady);
  }

  function expectEmpty(name: Block, message = BLOCKS[name].empty): void {
    expect(text(find(root(), byId(`${name}-empty`)))).toBe(message);
    expect(query(root(), byId(`${name}-content`))).toBeNull();
  }

  function expectError(name: Block): void {
    const error = find(root(), byId(`${name}-error`));
    expect(error.getAttribute('role')).toBe('alert');
    expect(text(error)).toContain(BLOCKS[name].error);
    expect(text(find(root(), byId(`${name}-retry`, 'button')))).toBe(
      'Reintentar',
    );
    expect(query(root(), byId(`${name}-content`))).toBeNull();
  }

  function retry(name: Block): Promise<void> {
    return click(find(root(), byId(`${name}-retry`, 'button')));
  }

  function nodes(): HTMLElement[] {
    return all(
      query(root(), byId('evolution-content', 'ul')),
      byId('evolution-node', 'li'),
    );
  }

  function idAttr(el: Element): number {
    return Number(el.getAttribute('data-pokemon-id'));
  }

  function nodeIds(): number[] {
    return nodes().map(idAttr);
  }

  function node(id: number): HTMLElement {
    return find(
      root(),
      `${byId('evolution-node', 'li')}[data-pokemon-id="${id}"]`,
    );
  }

  // Nodes nest, so only descendants owned by this node count.
  function own(li: HTMLElement, selector: string): HTMLElement | null {
    return (
      all(li, selector).find(
        (el) => el.closest(byId('evolution-node')) === li,
      ) ?? null
    );
  }

  function link(id: number): HTMLElement {
    return find(node(id), `:scope > ${byId('evolution-link', 'a')}`);
  }

  function nodeNames(): string[] {
    return nodes().map((li) => text(own(li, byId('evolution-name'))));
  }

  function conditionOf(li: HTMLElement): string | null {
    const el = own(li, byId('evolution-condition'));
    return el ? text(el) : null;
  }

  function conditions(): Array<string | null> {
    return nodes().map(conditionOf);
  }

  function condition(id: number): string | null {
    return conditionOf(node(id));
  }

  function currentNode(): number[] {
    return nodes()
      .filter((li) => own(li, `${byId('evolution-link')}[aria-current="page"]`))
      .map(idAttr);
  }

  function group(name: string): HTMLElement {
    return find(root(), byId(`matchups-${name}`));
  }

  function matchups(name: string): string[] {
    return all(group(name), byId('matchup', 'li')).map(
      (li) =>
        `${li.getAttribute('data-type')}:${li.getAttribute('data-multiplier')}`,
    );
  }

  function options(): HTMLElement[] {
    return all(
      query(root(), 'ul[aria-label="Formas disponibles"]'),
      byId('form-option', 'a'),
    );
  }

  function formId(a: HTMLElement): number {
    return Number(/^\/pokemon\/(\d+)$/.exec(a.getAttribute('href') ?? '')?.[1]);
  }

  function formIds(): number[] {
    return options().map(formId);
  }

  function formOptions(): string[] {
    // The active option may carry a decorative mark around its label.
    return options().map((a) => {
      const label = text(a).replace(/^[^\p{L}]+|[^\p{L})]+$/gu, '');
      return `${a.getAttribute('data-kind')} ${formId(a)} ${label}`;
    });
  }

  function currentForm(): number[] {
    return options()
      .filter((a) => a.getAttribute('aria-current') === 'page')
      .map(formId);
  }

  function panel(): HTMLElement {
    return find(root(), byId('form-panel'));
  }

  function formConditions(): string[] {
    return all(panel(), `${byId('form-conditions', 'ul')} > li`).map(text);
  }

  function formAbilities(): string[] {
    return all(panel(), `${byId('form-abilities', 'ul')} > li`).map(spacedText);
  }
});
