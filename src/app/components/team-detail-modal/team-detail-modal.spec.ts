import {
  HttpTestingController,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, isObservable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PokemonTeams } from '../../pages/pokemon-teams/pokemon-teams';
import { PokemonTeamsService } from '../../services/pokemon-team-service';
import { PokemonTeam } from '../../shared/interfaces';
import {
  all,
  atViewport,
  byId,
  contrast,
  find,
  follows,
  isDisabled,
  overflowing,
  pressKey,
  query,
  resetBrowserState,
  setValue,
  testProviders,
  text,
} from '../../testing/dom.fixtures';
import { FakePokeApi } from '../../testing/pokeapi-server.fixtures';
import {
  MEMBER_FIELDS,
  MemberPayload,
  NATURE_OPTIONS,
  TEAM_ID,
  TeamResponse,
  asTeam,
  memberPayload,
  memberResponse,
  payloadOf,
  recreatedTeam,
  teamFixture,
} from '../../testing/team.fixtures';
import { TeamDetailModalComponent } from './team-detail-modal';

const TEAMS_URL = `${environment.apiUrl}/pokemon/teams`;
const TEAM_URL = `${TEAMS_URL}/${TEAM_ID}`;
const SAVE_ERROR = 'No se pudieron guardar los cambios. Inténtalo de nuevo.';
const CHANGED_ERROR = 'El equipo cambió. Cierra y vuelve a abrirlo.';

type Loadout = { nature?: string; item?: string };

describe('TeamDetailModal S13 nature and held item', () => {
  let http: HttpTestingController;
  let pokeApi: FakePokeApi;
  let teams: PokemonTeamsService;
  let fixture: ComponentFixture<unknown>;
  let modal: TeamDetailModalComponent;
  let server: TeamResponse;

  beforeEach(() => {
    resetBrowserState();
    TestBed.configureTestingModule({ providers: testProviders() });
    http = TestBed.inject(HttpTestingController);
    pokeApi = new FakePokeApi(http);
    teams = TestBed.inject(PokemonTeamsService);
  });

  afterEach(() => {
    pokeApi.drain();
    http.verify();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('S13.1: shows nature and item in Spanish between info and EVs', async () => {
    await mount();
    const section = find(
      root(),
      `.pokemon-details ${byId('loadout', 'section')}`,
    );
    expect(text(find(section, 'h4'))).toBe('Naturaleza y objeto');
    expect(follows(find(root(), '.pokemon-info'), section)).toBeTrue();
    expect(follows(section, find(root(), '.evs-section'))).toBeTrue();
    expectValues('Miedosa', 'Bola Luminosa');
    expect(text(button('edit'))).toBe('Editar naturaleza y objeto');
    expect(query(root(), '#loadout-nature')).toBeNull();

    await selectTab(1);
    expectValues('Sin naturaleza', 'Sin objeto');
  });

  it('S13.1: stored values match regardless of case or accents', async () => {
    await mount(
      teamFixture([{ nature: 'HURANA', held_item: 'cinta eleccion' }]),
    );
    expectValues('Huraña', 'Cinta Elección');
    await edit();
    expect(natureSelect().value).toBe('lonely');
    expect(natureSelect().options.length).toBe(26);
  });

  it('S13.2: editing opens a labelled form with current values and focus', async () => {
    await mount();
    await edit();

    expect(text(find(root(), 'label[for="loadout-nature"]'))).toBe(
      'Naturaleza',
    );
    expect(text(find(root(), 'label[for="loadout-item"]'))).toBe('Objeto');
    const options = Array.from(natureSelect().options).map((o) => [
      o.value,
      // Accept a plain hyphen in place of the typographic minus.
      text(o).replace(/-(?=[A-Z])/g, '−'),
    ]);
    expect(options).toEqual([['', 'Sin naturaleza'], ...NATURE_OPTIONS]);
    expect(natureSelect().value).toBe('timid');
    expect(document.activeElement).toBe(natureSelect());

    const input = itemInput();
    expect(input.value).toBe('Bola Luminosa');
    expect(input.getAttribute('list')).toBe('loadout-items');
    expect(input.getAttribute('maxlength')).toBe('100');
    const suggestions = all<HTMLOptionElement>(
      find(root(), 'datalist#loadout-items'),
      'option',
    ).map((o) => o.value);
    expect(suggestions).toEqual(
      jasmine.arrayContaining(['Restos', 'Vidasfera', 'Espray Bucal']),
    );
    expect(suggestions.length).toBe(23);
    expect(text(button('save'))).toBe('Guardar cambios');
    expect(text(button('cancel'))).toBe('Cancelar');
  });

  it('S13.3: saving reads the team and then puts only team_members', async () => {
    await mount();
    await selectTab(1);
    await startSave({ nature: 'jolly', item: 'Restos' });

    expect(pending('PUT').length).withContext('PUT before GET').toBe(0);
    await answerGet();
    const body = await answerPut();

    expect(Object.keys(body)).toEqual(['team_members']);
    expect(body.team_members?.[1].nature).toBe('jolly');
    expect(body.team_members?.[1].held_item).toBe('leftovers');
    expectNoRequests();
  });

  it('S13.3: catalog matches ignore case and accents; free text is trimmed', async () => {
    await mount();
    const first = await save({ item: '  panuelo ELECCION ' });
    expect(first[0].held_item).toBe('choice-scarf');
    expectValues('Miedosa', 'Pañuelo Elección');

    const second = await save({ item: '  life-orb ' });
    expect(second[0].held_item).toBe('life-orb');

    const third = await save({ item: '  Charizardita X ' });
    expect(third[0].held_item).toBe('Charizardita X');
  });

  it('S13.4: every untouched field comes unchanged from the fresh GET', async () => {
    await mount();
    const fresh = teamFixture([
      { level: 80, move_3: 'surf', evs: { hp: 8, 'special-defense': 100 } },
      { nickname: 'Desde otra pestaña' },
      { held_item: 'life-orb', pokemon_types: null },
    ]);
    // A field missing in the response must still travel as null.
    const expected = fresh.team_members.map(payloadOf);
    delete (fresh.team_members[2] as Partial<MemberPayload>).move_4;
    expected[0].nature = 'jolly';

    await startSave({ nature: 'jolly' });
    await answerGet(fresh);
    const body = await answerPut();

    expect(body.team_members?.length).toBe(3);
    for (const member of body.team_members ?? []) {
      expect(Object.keys(member).sort()).toEqual([...MEMBER_FIELDS].sort());
    }
    expect(body.team_members).toEqual(expected);
  });

  it('S13.5: only the edited position changes among equal pokemon', async () => {
    await mount();
    const expected = server.team_members.map(payloadOf);
    expected[1].held_item = 'leftovers';

    await selectTab(1);
    expect(await save({ item: 'Restos' })).toEqual(expected);
  });

  it('S13.6: clearing both fields sends null', async () => {
    await mount();
    const [member] = await save({ nature: '', item: '   ' });
    expect(member.nature).toBeNull();
    expect(member.held_item).toBeNull();
    expectValues('Sin naturaleza', 'Sin objeto');
  });

  it('S13.7: after saving the same member stays selected with its new id', async () => {
    await mount();
    let emitted: PokemonTeam[] = [];
    teams.teams$.subscribe((list) => (emitted = list));
    await selectTab(1);
    await startSave({ nature: 'jolly', item: 'Restos' });
    await answerGet();
    // The backend may return members in another order.
    await answerPut((list) => [...list].reverse());

    expect(query(root(), '#loadout-nature')).toBeNull();
    expectValues('Alegre', 'Restos');
    const success = find(root(), byId('loadout-success'));
    expect(success.getAttribute('role')).toBe('status');
    expect(text(success)).toBe('Cambios guardados.');
    expect(all(root(), '.pokemon-tab.active').map(text)).toEqual(['Rayo']);
    expect(emitted[0]?.team_members.map((m) => m.id)).toEqual([202, 201, 200]);
    expect(modal.team?.team_members.map((m) => m.id)).toEqual([202, 201, 200]);

    modal.startEditingLevel();
    modal.tempLevel = 90;
    modal.saveLevel();
    expect(takeOne('PATCH', `${TEAM_URL}/members/201/level`)).toBeDefined();
  });

  it('S13.7: /equipos keeps the updated team and the success notice', async () => {
    server = teamFixture();
    const page = TestBed.createComponent(PokemonTeams);
    fixture = page;
    await settle();
    takeOne('GET', TEAMS_URL)?.flush(structuredClone([server]));
    await settle();
    await click(find(root(), '.team-card'));
    await selectTab(2);

    await save({ nature: 'calm' });

    expect(page.componentInstance.selectedTeam?.team_members[2].id).toBe(202);
    expect(text(find(root(), byId('loadout-success')))).toBe(
      'Cambios guardados.',
    );
    expect(all(root(), '.pokemon-tab.active').map(text)).toEqual(['Charizard']);
    expectValues('Serena', 'Botas Gruesas');
  });

  it('S13.8: a failed GET sends no PUT and keeps the draft', async () => {
    await mount();
    const before = structuredClone(modal.team);
    await startSave({ nature: 'jolly', item: 'Restos' });
    await failRequest('GET', 500, 'Error interno del servidor');

    expectNoRequests();
    expectFailedDraft();
    expect(modal.team).toEqual(before!);
  });

  it('S13.8: a failed PUT keeps the draft and a retry starts with a GET', async () => {
    await mount();
    const before = structuredClone(modal.team);
    await startSave({ nature: 'jolly', item: 'Restos' });
    await answerGet();
    await failRequest('PUT', 422, [{ loc: ['body'], msg: 'detalle interno' }]);

    expectNoRequests();
    expectFailedDraft();
    expect(text(root())).not.toContain('detalle interno');
    expect(modal.team).toEqual(before!);
    expect(teams.currentTeams[0]).toEqual(before!);

    await click(button('save'));
    await answerGet();
    await answerPut();
    expectValues('Alegre', 'Restos');
    expect(query(root(), byId('loadout-error'))).toBeNull();
  });

  it('S13.9: a member recreated elsewhere aborts without PUT', async () => {
    await mount();
    await startSave({ nature: 'jolly' });
    await answerGet(recreatedTeam(server, server.team_members));

    expectNoRequests();
    expectError(CHANGED_ERROR);
  });

  it('S13.9: a reused id for another pokemon aborts without PUT', async () => {
    await mount();
    const fresh = teamFixture([{ pokemon_id: 26, pokemon_name: 'raichu' }]);
    await startSave({ nature: 'jolly' });
    await answerGet(fresh);

    expectNoRequests();
    expectError(CHANGED_ERROR);
  });

  it('S13.9: more than six members aborts without PUT', async () => {
    await mount();
    const fresh = teamFixture();
    for (let i = 0; i < 4; i++) {
      fresh.team_members.push(
        memberResponse(memberPayload({ position: 10 + i }), 300 + i),
      );
    }
    await startSave({ nature: 'jolly' });
    await answerGet(fresh);

    expectNoRequests();
    expect(query(root(), byId('loadout-error'))).not.toBeNull();
  });

  it('S13.10: while saving the modal is locked and ignores a second submit', async () => {
    await mount();
    const closed = jasmine.createSpy('closed');
    modal.closed.subscribe(closed);
    await edit();
    await fill({ nature: 'jolly' });
    const saveButton = button('save');
    saveButton.click();
    saveButton.click();
    await settle();

    expect(text(button('save'))).toBe('Guardando…');
    const locked = [
      natureSelect(),
      itemInput(),
      button('save'),
      button('cancel'),
      ...tabs(),
      find(root(), '.btn-close'),
      find(root(), '.btn-close-modal'),
    ];
    for (const control of locked) {
      expect(isDisabled(control))
        .withContext(control.outerHTML.slice(0, 80))
        .toBeTrue();
    }

    modal.startEditingNickname();
    modal.startEditingLevel();
    modal.startEditingMoves();
    modal.close();
    await click(find(root(), '.modal-overlay'));
    expect([
      modal.editingNickname,
      modal.editingLevel,
      modal.editingMoves,
    ]).toEqual([false, false, false]);
    expect(closed).not.toHaveBeenCalled();
    expect(modal.isVisible).toBeTrue();

    await answerGet();
    await answerPut();
    expectNoRequests();
    expect(tabs().some(isDisabled)).toBeFalse();
  });

  it('S13.11: editing is locked during other edits and their PATCH', async () => {
    await mount();
    const edits: Array<[string, () => void, () => void, () => void]> = [
      [
        'nickname',
        () => modal.startEditingNickname(),
        () => modal.cancelEditingNickname(),
        () => modal.saveNickname(),
      ],
      [
        'level',
        () => modal.startEditingLevel(),
        () => modal.cancelEditingLevel(),
        () => modal.saveLevel(),
      ],
      [
        'moves',
        () => modal.startEditingMoves(),
        () => modal.cancelEditingMoves(),
        () => modal.saveMoves(),
      ],
    ];
    // Removing a focused editor fires its (blur) save; keep PATCH calls explicit.
    root().addEventListener('blur', (e) => e.stopPropagation(), true);
    for (const [field, start, cancel, submit] of edits) {
      expect(isDisabled(button('edit')))
        .withContext(`${field} idle`)
        .toBeFalse();
      start();
      await settle();
      expect(isDisabled(button('edit')))
        .withContext(`${field} editing`)
        .toBeTrue();
      cancel();
      await settle();
      expect(isDisabled(button('edit')))
        .withContext(`${field} cancelled`)
        .toBeFalse();

      start();
      submit();
      // The PATCH alone must keep the lock even if the editor is dismissed.
      cancel();
      await settle();
      expect(isDisabled(button('edit')))
        .withContext(`${field} pending`)
        .toBeTrue();
      takeOne('PATCH', `${TEAM_URL}/members/100/${field}`)?.flush({});
      await settle();
      expect(isDisabled(button('edit')))
        .withContext(`${field} done`)
        .toBeFalse();
    }
  });

  it('S13.12: save stays disabled without changes or with an invalid item', async () => {
    await mount();
    await edit();
    expect(isDisabled(button('save')))
      .withContext('no changes')
      .toBeTrue();

    await fill({ item: '<b>Restos</b>' });
    expect(isDisabled(button('save')))
      .withContext('invalid')
      .toBeTrue();
    const error = find(root(), byId('loadout-item-error'));
    expect(text(error)).toBe("Usa solo letras, números, espacios y - _ ' .");
    expect(itemInput().getAttribute('aria-invalid')).toBe('true');
    const described = (itemInput().getAttribute('aria-describedby') ?? '')
      .split(/\s+/)
      .map((id) => document.getElementById(id));
    expect(described.some((el) => el?.contains(error))).toBeTrue();

    await fill({ item: "Objeto_raro-2 d'Ñu." });
    expect(isDisabled(button('save')))
      .withContext('valid')
      .toBeFalse();
    expect(query(root(), byId('loadout-item-error'))).toBeNull();
  });

  it('S13.12: Cancel and Escape discard the draft and restore focus', async () => {
    await mount();
    const dismissals: Array<() => Promise<void>> = [
      () => click(button('cancel')),
      async () => {
        pressKey(itemInput(), 'Escape');
        await settle();
      },
    ];
    for (const dismiss of dismissals) {
      await edit();
      await fill({ nature: 'jolly', item: 'Restos' });
      await dismiss();

      expect(query(root(), '#loadout-nature')).toBeNull();
      expect(modal.isVisible).toBeTrue();
      expectValues('Miedosa', 'Bola Luminosa');
      expect(document.activeElement).toBe(button('edit'));
      expectNoRequests();
    }
    await edit();
    expect(natureSelect().value).toBe('timid');
  });

  it('S13.13: switching member discards the draft and notices', async () => {
    await mount();
    await edit();
    await fill({ nature: 'jolly' });
    await selectTab(2);
    expect(query(root(), '#loadout-nature')).toBeNull();
    expectValues('Modesta', 'Botas Gruesas');

    await save({ nature: 'calm' });
    find(root(), byId('loadout-success'));
    await selectTab(0);
    expect(query(root(), byId('loadout-success'))).toBeNull();
    expectValues('Miedosa', 'Bola Luminosa');
  });

  it('S13.13: closing the modal discards the draft and notices', async () => {
    await mount();
    await startSave({ nature: 'jolly' });
    await failRequest('GET', 500, 'x');
    expectError(SAVE_ERROR);

    await click(find(root(), '.btn-close'));
    fixture.componentRef.setInput('isVisible', false);
    await settle();
    fixture.componentRef.setInput('isVisible', true);
    await settle();
    await selectTab(0);

    expect(query(root(), '#loadout-nature')).toBeNull();
    expect(query(root(), byId('loadout-error'))).toBeNull();
    expectValues('Miedosa', 'Bola Luminosa');
  });

  it('S13.14: an unknown nature is kept when only the item changes', async () => {
    await mount(teamFixture([{ nature: 'Legendaria' }]));
    expectValues('Legendaria', 'Bola Luminosa');
    await edit();
    expect(text(natureSelect().selectedOptions[0])).toContain('Legendaria');
    await fill({ item: 'Restos' });
    await click(button('save'));
    await answerGet();
    const [member] = (await answerPut()).team_members ?? [];
    expect(member?.nature).toBe('Legendaria');
    expect(member?.held_item).toBe('leftovers');
  });

  it('S13.14: an untouched legacy item is kept verbatim and shown as text', async () => {
    const legacy = ' <b>Orbe</b> & cía! ';
    await mount(teamFixture([{ held_item: legacy }]));
    const value = find(root(), byId('loadout-item-value'));
    expect(text(value)).toContain('<b>Orbe</b> & cía!');
    expect(query(value, 'b')).toBeNull();

    const [member] = await save({ nature: 'jolly' });
    expect(member.held_item).toBe(legacy);
    expect(member.nature).toBe('jolly');
  });

  it('S13.12: the service rejects oversized values without requests', async () => {
    type Update = (
      teamId: number,
      target: { id: number; position: number; pokemon_id: number },
      patch: { nature?: string | null; held_item?: string | null },
    ) => Observable<PokemonTeam>;
    const update = (teams as unknown as Record<string, Update | undefined>)[
      'updateTeamMemberLoadout'
    ];
    expect(typeof update)
      .withContext('updateTeamMemberLoadout')
      .toBe('function');
    if (typeof update !== 'function') {
      return;
    }
    for (const patch of [
      { nature: 'a'.repeat(51) },
      { held_item: 'a'.repeat(101) },
    ]) {
      let rejected = false;
      try {
        const result = update.call(
          teams,
          TEAM_ID,
          { id: 100, position: 2, pokemon_id: 25 },
          patch,
        );
        expect(isObservable(result)).toBeTrue();
        result.subscribe({ error: () => (rejected = true) });
      } catch {
        rejected = true;
      }
      expect(rejected).toBeTrue();
      expectNoRequests();
    }
  });

  it('S13.15: the form fits in 390 px and its buttons meet 4.5:1', async () => {
    await mount();
    expect(contrast(button('edit'))).toBeGreaterThanOrEqual(4.5);
    await edit();
    await fill({ nature: 'jolly' });
    for (const name of ['save', 'cancel']) {
      expect(contrast(button(name)))
        .withContext(name)
        .toBeGreaterThanOrEqual(4.5);
    }
    atViewport(root(), 390, (copy) => {
      const section = find(copy, byId('loadout'));
      expect(overflowing(section)).toEqual([]);
      for (const control of all(section, 'select, input, button')) {
        expect(control.getBoundingClientRect().width).toBeGreaterThan(0);
      }
    });
  });

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function settle(): Promise<void> {
    return pokeApi.settle(fixture);
  }

  async function mount(team = teamFixture()): Promise<void> {
    server = team;
    teams.loadTeams().subscribe();
    takeOne('GET', TEAMS_URL)?.flush([asTeam(team)]);
    const created = TestBed.createComponent(TeamDetailModalComponent);
    fixture = created;
    modal = created.componentInstance;
    created.componentRef.setInput('team', teams.currentTeams[0]);
    created.componentRef.setInput('isVisible', true);
    await settle();
  }

  async function click(target: HTMLElement): Promise<void> {
    target.click();
    await settle();
  }

  function button(name: string): HTMLButtonElement {
    return find<HTMLButtonElement>(root(), byId(`loadout-${name}`, 'button'));
  }

  function natureSelect(): HTMLSelectElement {
    return find<HTMLSelectElement>(root(), 'select#loadout-nature');
  }

  function itemInput(): HTMLInputElement {
    return find<HTMLInputElement>(root(), 'input#loadout-item');
  }

  function tabs(): HTMLElement[] {
    return all(root(), '.pokemon-tab');
  }

  async function selectTab(index: number): Promise<void> {
    const tab = tabs()[index];
    expect(tab).withContext(`tab ${index}`).toBeDefined();
    if (tab) {
      await click(tab);
    }
  }

  function edit(): Promise<void> {
    return click(button('edit'));
  }

  async function fill({ nature, item }: Loadout): Promise<void> {
    if (nature !== undefined) {
      setValue(natureSelect(), nature);
      await settle();
    }
    if (item !== undefined) {
      setValue(itemInput(), item);
      await settle();
    }
  }

  async function startSave(loadout: Loadout): Promise<void> {
    await edit();
    await fill(loadout);
    await click(button('save'));
  }

  async function save(loadout: Loadout): Promise<MemberPayload[]> {
    await startSave(loadout);
    await answerGet();
    const body = await answerPut();
    return (
      body.team_members ?? server.team_members.map(() => ({}) as MemberPayload)
    );
  }

  function pending(method: string, url = TEAM_URL): TestRequest[] {
    return http.match((r) => r.method === method && r.url === url);
  }

  function takeOne(method: string, url = TEAM_URL): TestRequest | undefined {
    const found = pending(method, url);
    expect(found.length).withContext(`${method} ${url}`).toBe(1);
    return found[0];
  }

  function expectNoRequests(): void {
    expect(
      http.match(() => true).map((r) => `${r.request.method} ${r.request.url}`),
    ).toEqual([]);
  }

  async function answerGet(team = server): Promise<void> {
    takeOne('GET')?.flush(structuredClone(team));
    await settle();
  }

  async function answerPut(
    arrange: <T>(list: T[]) => T[] = (list) => list,
  ): Promise<{ team_members?: MemberPayload[] }> {
    const req = takeOne('PUT');
    if (!req) {
      return {};
    }
    // Serialized so that undefined keys count as missing, as on the wire.
    const body = JSON.parse(JSON.stringify(req.request.body));
    const next = recreatedTeam(server, body.team_members ?? []);
    next.team_members = arrange(next.team_members);
    server = next;
    req.flush(structuredClone(next));
    await settle();
    return body;
  }

  async function failRequest(
    method: string,
    status: number,
    detail: unknown,
  ): Promise<void> {
    takeOne(method)?.flush({ detail }, { status, statusText: 'Error' });
    await settle();
  }

  function expectValues(nature: string, item: string): void {
    // The value may be followed by the nature's stat modifiers.
    expect(text(find(root(), byId('loadout-nature-value')))).toMatch(
      new RegExp(`(^|: )${nature}( \\(.*\\))?$`),
    );
    expect(text(find(root(), byId('loadout-item-value')))).toMatch(
      new RegExp(`(^|: )${item}$`),
    );
  }

  function expectError(message: string): void {
    const error = find(root(), byId('loadout-error'));
    expect(error.getAttribute('role')).toBe('alert');
    expect(text(error)).toBe(message);
  }

  function expectFailedDraft(): void {
    expectError(SAVE_ERROR);
    expect(natureSelect().value).toBe('jolly');
    expect(itemInput().value).toBe('Restos');
    expect(isDisabled(button('save'))).toBeFalse();
    expect(query(root(), byId('loadout-success'))).toBeNull();
  }
});
