import {
  HttpTestingController,
  TestRequest,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PokemonTeamsService } from '../../services/pokemon-team-service';
import {
  PokemonTeam,
  PokemonTeamMemberResponse,
} from '../../shared/interfaces';
import {
  MountedPage,
  Moves,
  TEAMS_URL,
  VALIDATION_DETAIL,
  createPage,
  currentModal,
  divergentResponse,
  moves,
  movesOf,
  openRequests,
  reject,
  respond,
  sentBody,
  setUpTestBed,
  takeRequest,
  tearDownTestBed,
  withoutMoves,
} from '../../testing/active-team.fixtures';
import { all, find, query, text } from '../../testing/dom.fixtures';
import {
  MemberResponse,
  TEAM_ID,
  TeamResponse,
  asTeam,
  teamFixture,
} from '../../testing/team.fixtures';
import { TeamDetailModalComponent } from './team-detail-modal';

const FULL = ['surf', 'rest', 'protect', 'agility'];
const BLANK = ['', '', '', ''];
const EMPTY = 'Vacío';
const GENERIC_ERROR = 'Error al actualizar los movimientos';
const SAVE = '.btn-save-moves';
const SAVED = moves(null, 'tackle', null, 'growl');
const SAVED_LABELS = [EMPTY, 'Tackle', EMPTY, 'Growl'];

describe('TeamDetailModal B1 moves', () => {
  let http: HttpTestingController;
  let teams: PokemonTeamsService;
  let view: MountedPage<TeamDetailModalComponent>;
  let modal: TeamDetailModalComponent;
  let server: TeamResponse;
  let member: PokemonTeamMemberResponse;

  beforeEach(() => {
    http = setUpTestBed();
    teams = TestBed.inject(PokemonTeamsService);
    server = teamFixture([moves(...FULL)]);
  });

  afterEach(() => tearDownTestBed(http));

  it('B1.1: sends the four slots trimmed, with null for blank ones', async () => {
    await mount();
    const req = await save(['  surf ', '', '   ', 'agility']);
    expect(sentBody(req)).toEqual(moves('surf', null, null, 'agility'));
  });

  for (const index of [0, 1, 2, 3]) {
    it(`B1.2: clearing slot ${index + 1} sends null there and keeps the others`, async () => {
      await mount();
      await edit();
      all(view.root, '.clear-slot')[index]?.click();
      await click(SAVE);
      const req = takePatch();
      const expected = moves(
        ...FULL.map((move, i) => (i === index ? null : move)),
      );
      expect(sentBody(req)).toEqual(expected);
    });
  }

  for (const cached of [true, false]) {
    const where = cached ? 'in cache' : 'out of cache';

    it(`B1.5: shows the moves of the response for a team ${where}`, async () => {
      await mount(cached);
      await answer(await save(), SAVED);
      expect(shown()).toEqual(SAVED_LABELS);
      expect(movesOf(member)).toEqual(SAVED);
    });

    it(`B1.6: keeps the other fields and the reference of a member ${where}`, async () => {
      await mount(cached);
      const req = await save();
      respond(req, divergentResponse(server.team_members[0], SAVED));
      await view.settle();
      expect(modal.selectedPokemon).toBe(member);
      expect(withoutMoves(member)).toEqual(
        withoutMoves(server.team_members[0]),
      );
    });
  }

  it('B1.5: applies the response to the member that started the save', async () => {
    await mount(false);
    const other = team().team_members[1];
    const req = await save();
    modal.selectPokemon(other);
    await answer(req, SAVED);

    expect(movesOf(member)).toEqual(SAVED);
    expect(movesOf(other)).toEqual(movesOf(server.team_members[1]));
  });

  const failures: Array<[string, number, unknown, string]> = [
    ['a text detail', 404, 'Miembro no encontrado', 'Miembro no encontrado'],
    ['a 422 list', 422, VALIDATION_DETAIL, GENERIC_ERROR],
    ['no detail', 500, undefined, GENERIC_ERROR],
  ];
  for (const [name, status, detail, message] of failures) {
    it(`B1.7: an error with ${name} keeps the moves and closes the editor`, async () => {
      await mount();
      const req = await save();
      expect(movesOf(member)).toEqual(moves(...FULL));

      reject(req, status, detail ?? null);
      await view.settle();
      expect(currentModal().message).toBe(message);
      expect(movesOf(member)).toEqual(moves(...FULL));
      expect(query(view.root, SAVE)).toBeNull();
    });
  }

  it('B1.8: refuses to save four blank slots', async () => {
    await mount();
    await edit(['', ' ', '', '']);
    await click(SAVE);
    expect(currentModal().message).toBe(
      'Debes ingresar al menos un movimiento',
    );
    expect(openRequests(http)).toEqual([]);
  });

  it('B1.9: sends once, then closes the editor and confirms', async () => {
    await mount();
    const req = await save();
    modal.saveMoves();
    expect(openRequests(http)).toEqual([]);
    expect(teams.isTeamWriting(TEAM_ID)).toBeTrue();

    await answer(req, SAVED);
    expect(query(view.root, SAVE)).toBeNull();
    expect(currentModal().message).toBe(
      'Movimientos actualizados correctamente',
    );
  });

  it('B1.10: treats null, empty and missing slots alike', async () => {
    await mount();
    Object.assign(member, moves(null, '', null, 'surf'));
    delete member.move_3;

    expect([0, 1, 2, 3].map((i) => modal.getMoveNameForSlot(i))).toEqual([
      EMPTY,
      EMPTY,
      EMPTY,
      'surf',
    ]);
    expect(modal.hasMoves()).toBeTrue();

    modal.startEditingMoves();
    expect(modal.editingMoves).toBeTrue();
    expect(modal.tempMoves).toEqual(['', '', '', 'surf']);

    modal.cancelEditingMoves();
    expect(modal.editingMoves).toBeFalse();
    expect(modal.tempMoves).toEqual(BLANK);

    member.move_4 = null;
    expect(modal.hasMoves()).toBeFalse();
  });

  it('B1.10: without a selected member there are no moves', async () => {
    await mount();
    modal.selectedPokemon = null;
    expect(modal.hasMoves()).toBeFalse();
    expect(modal.getMoveNameForSlot(0)).toBe(EMPTY);
  });

  it('B1.11: renders four slots both when viewing and when editing', async () => {
    await mount();
    expect(shown()).toEqual(['Surf', 'Rest', 'Protect', 'Agility']);
    await edit();
    expect(all(view.root, '.move-select').length).toBe(4);
  });

  async function mount(cached = true): Promise<void> {
    if (cached) {
      teams.loadTeams().subscribe();
      respond(takeRequest(http, 'GET', TEAMS_URL), [server]);
    }
    view = createPage(http, TeamDetailModalComponent);
    modal = view.page;
    const ref = view.fixture.componentRef;
    ref.setInput('team', cached ? teams.currentTeams[0] : asTeam(server));
    ref.setInput('isVisible', true);
    member = team().team_members[0];
    await view.settle();
  }

  function team(): PokemonTeam {
    return modal.team ?? asTeam(server);
  }

  function shown(): string[] {
    return all(view.root, '.slot-move').map(text);
  }

  async function click(selector: string): Promise<void> {
    find(view.root, selector).click();
    await view.settle();
  }

  async function edit(draft?: string[]): Promise<void> {
    await click('.btn-edit-moves');
    if (draft) {
      // The selects only offer known moves; untrimmed text needs the model.
      modal.tempMoves = [...draft];
    }
  }

  async function save(
    draft = ['growl', 'leer', '', ''],
  ): Promise<TestRequest | undefined> {
    await edit(draft);
    await click(SAVE);
    return takePatch();
  }

  function takePatch(): TestRequest | undefined {
    return takeRequest(
      http,
      'PATCH',
      `${TEAMS_URL}/${TEAM_ID}/members/${member.id}/moves`,
    );
  }

  async function answer(
    req: TestRequest | undefined,
    saved: Moves,
  ): Promise<void> {
    const body: MemberResponse = { ...server.team_members[0], ...saved };
    respond(req, body);
    await view.settle();
  }
});
