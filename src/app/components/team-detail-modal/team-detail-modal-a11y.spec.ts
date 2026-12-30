import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { environment } from '../../../environments/environment';
import { PokemonTeams } from '../../pages/pokemon-teams/pokemon-teams';
import { ModalService } from '../../services/modal.service';
import { PokemonTeamsService } from '../../services/pokemon-team-service';
import {
  all,
  byId,
  find,
  isDisabled,
  labelledBy,
  pressKey,
  query,
  resetBrowserState,
  setValue,
  testProviders,
  text,
} from '../../testing/dom.fixtures';
import { FakePokeApi } from '../../testing/pokeapi-server.fixtures';
import {
  TEAM_ID,
  TeamResponse,
  recreatedTeam,
  teamFixture,
} from '../../testing/team.fixtures';
import { TeamDetailModalComponent } from './team-detail-modal';

const TEAMS_URL = `${environment.apiUrl}/pokemon/teams`;
const TEAM_URL = `${TEAMS_URL}/${TEAM_ID}`;
const LEVEL_URL = `${TEAM_URL}/members/100/level`;

describe('TeamDetailModal accessibility and sync', () => {
  let http: HttpTestingController;
  let pokeApi: FakePokeApi;
  let page: ComponentFixture<PokemonTeams>;
  let modal: TeamDetailModalComponent;

  const root = () => page.nativeElement as HTMLElement;
  const el = <T extends HTMLElement = HTMLElement>(selector: string) =>
    find<T>(root(), selector);
  const settle = () => pokeApi.settle(page);
  const opener = () => el<HTMLButtonElement>('.team-card h3 button');

  async function click(selector: string) {
    el(selector).click();
    await settle();
  }

  function answer(method: string, body: object, status = 200) {
    http
      .expectOne({ method, url: TEAM_URL })
      .flush(body, { status, statusText: status === 200 ? 'OK' : 'Error' });
  }

  function tab(shiftKey = false): KeyboardEvent {
    const event = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey,
      bubbles: true,
      cancelable: true,
    });
    document.activeElement!.dispatchEvent(event);
    return event;
  }

  async function startSave() {
    await click(byId('loadout-edit'));
    setValue(el<HTMLSelectElement>('#loadout-nature'), 'jolly');
    await settle();
    await click(byId('loadout-save'));
    answer('GET', teamFixture());
    await settle();
  }

  function tryOtherEdits(): boolean[] {
    modal.startEditingNickname();
    modal.startEditingLevel();
    modal.startEditingMoves();
    return [modal.editingNickname, modal.editingLevel, modal.editingMoves];
  }

  beforeEach(async () => {
    resetBrowserState();
    TestBed.configureTestingModule({ providers: testProviders() });
    http = TestBed.inject(HttpTestingController);
    pokeApi = new FakePokeApi(http);
    page = TestBed.createComponent(PokemonTeams);
    await settle();
    http.expectOne(TEAMS_URL).flush([teamFixture()]);
    await settle();
    modal = page.debugElement.query(
      By.directive(TeamDetailModalComponent),
    ).componentInstance;
  });

  afterEach(() => {
    pokeApi.drain();
    http.verify();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('S13: the team name is a button that opens the dialog once', async () => {
    const open = spyOn(
      page.componentInstance,
      'openTeamDetail',
    ).and.callThrough();
    expect(opener().getAttribute('aria-haspopup')).toBe('dialog');
    opener().focus();
    opener().click();
    await settle();

    expect(open).toHaveBeenCalledTimes(1);
    const dialog = el('[role="dialog"]');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(labelledBy(dialog)).toBe(el('.modal-header h2'));
    expect(document.activeElement).toBe(el('.modal-header h2'));
    expect(el('.btn-close').getAttribute('aria-label')).toBeTruthy();
    expect(all(root(), '.pokemon-tab[aria-current="true"]').map(text)).toEqual([
      'Chispa',
    ]);

    await click('.btn-close');
    expect(document.activeElement).toBe(opener());
  });

  it('S13: closing after a card click returns focus to that card', async () => {
    await click('.team-card');
    await click('.btn-close-modal');
    expect(document.activeElement).toBe(opener());
  });

  it('S13: Tab stays inside the dialog unless the global modal is open', async () => {
    await click('.team-card');
    expect(tab(true).defaultPrevented).toBeTrue();
    expect(document.activeElement).toBe(el('.btn-close-modal'));
    expect(tab().defaultPrevented).toBeTrue();
    expect(document.activeElement).toBe(el('.btn-close'));
    expect(tab().defaultPrevented).toBeFalse();

    TestBed.inject(ModalService).showInfo('Aviso');
    el('.btn-close-modal').focus();
    expect(tab().defaultPrevented).toBeFalse();
  });

  it('S13: saving, success and validation are announced', async () => {
    await click('.team-card');
    const progress = el(byId('loadout-progress'));
    expect(progress.getAttribute('role')).toBe('status');
    expect(text(progress)).toBe('');

    await click(byId('loadout-edit'));
    const live = el(byId('loadout-item-live'));
    expect(live.getAttribute('aria-live')).toBe('polite');
    setValue(el<HTMLInputElement>('#loadout-item'), '<x>');
    await settle();
    expect(live.contains(el(byId('loadout-item-error')))).toBeTrue();

    setValue(el<HTMLInputElement>('#loadout-item'), 'Restos');
    await settle();
    await click(byId('loadout-save'));
    expect(text(progress)).toBe('Guardando…');
    answer('GET', teamFixture());
    const put = http.expectOne({ method: 'PUT', url: TEAM_URL });
    put.flush(recreatedTeam(teamFixture(), put.request.body.team_members));
    await settle();

    expect(text(progress)).toBe('');
    const described = el(byId('loadout-edit')).getAttribute('aria-describedby');
    expect(document.getElementById(described!)).toBe(
      el(byId('loadout-success')),
    );
  });

  it('S13.11: a lock raised while editing is explained in the form', async () => {
    await click('.team-card');
    await click(byId('loadout-edit'));
    modal.startEditingMoves();
    await settle();
    const described = el(byId('loadout-save')).getAttribute('aria-describedby');
    expect(text(document.getElementById(described!))).toContain('Termina');
  });

  it('S13.11: a write started elsewhere locks the editor', async () => {
    await click('.team-card');
    TestBed.inject(PokemonTeamsService).updateTeamEVs(TEAM_ID, []).subscribe();
    await settle();
    expect(isDisabled(el(byId('loadout-edit')))).toBeTrue();
    http.expectOne(`${TEAM_URL}/update-evs`).flush({});
    await settle();
    expect(isDisabled(el(byId('loadout-edit')))).toBeFalse();
  });

  it('S13: Enter followed by blur sends a single level PATCH', async () => {
    await click('.team-card');
    modal.startEditingLevel();
    await settle();
    const input = el('.level-edit-input');
    input.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
    input.dispatchEvent(new Event('blur'));
    http.expectOne(LEVEL_URL).flush({});
    // The input is still in the DOM until the next render.
    input.dispatchEvent(new Event('blur'));
    http.expectNone(LEVEL_URL);
  });

  it('S13.9: a changed team blocks other edits until reopened', async () => {
    await click('.team-card');
    await click(byId('loadout-edit'));
    setValue(el<HTMLSelectElement>('#loadout-nature'), 'jolly');
    await settle();
    await click(byId('loadout-save'));
    answer('GET', recreatedTeam(teamFixture(), teamFixture().team_members));
    await settle();

    expect(tryOtherEdits()).toEqual([false, false, false]);
    find(root(), byId('team-stale'));
    await click('.btn-close');
    await click('.team-card');
    expect(query(root(), byId('team-stale'))).toBeNull();
    modal.startEditingMoves();
    expect(modal.editingMoves).toBeTrue();
  });

  it('S13.8: an unapplied uncertain PUT adopts the fresh team and keeps the draft', async () => {
    await click('.team-card');
    await startSave();
    answer('PUT', {}, 502);
    const fresh: TeamResponse = recreatedTeam(
      teamFixture(),
      teamFixture().team_members,
    );
    answer('GET', fresh);
    await settle();

    expect(modal.selectedPokemon?.id).toBe(200);
    expect(page.componentInstance.selectedTeam?.team_members[0].id).toBe(200);
    expect(el<HTMLSelectElement>('#loadout-nature').value).toBe('jolly');
    find(root(), byId('loadout-error'));

    await click(byId('loadout-save'));
    answer('GET', fresh);
    const put = http.expectOne({ method: 'PUT', url: TEAM_URL });
    put.flush(recreatedTeam(fresh, put.request.body.team_members));
    await settle();
    find(root(), byId('loadout-success'));
  });

  it('S13.8: edits stay blocked until the team can be reread', async () => {
    await click('.team-card');
    await startSave();
    answer('PUT', {}, 504);
    answer('GET', {}, 500);
    await settle();

    expect(tryOtherEdits()).toEqual([false, false, false]);
    expect(isDisabled(el(byId('loadout-save')))).toBeTrue();

    await click(byId('team-resync-retry'));
    answer('GET', {}, 500);
    await settle();
    expect(text(el(byId('team-resync')))).toContain('No se pudo cargar');

    await click(byId('team-resync-retry'));
    answer('GET', recreatedTeam(teamFixture(), teamFixture().team_members));
    await settle();
    expect(query(root(), byId('team-resync'))).toBeNull();
    expect(modal.selectedPokemon?.id).toBe(200);
    expect(isDisabled(el(byId('loadout-save')))).toBeFalse();
  });

  async function leaveUnconfirmed() {
    await click('.team-card');
    await startSave();
    answer('PUT', {}, 504);
    answer('GET', {}, 500);
    await settle();
  }

  it('S16b: the draft stays locked until the team is reread', async () => {
    await leaveUnconfirmed();
    const controls = [
      el('#loadout-nature'),
      el('#loadout-item'),
      el(byId('loadout-save')),
      el(byId('loadout-cancel')),
      ...all(root(), '.pokemon-tab'),
    ];
    expect(controls.every(isDisabled)).toBeTrue();

    pressKey(el('#loadout-nature'), 'Escape');
    pressKey(el('#team-detail-title'), 'Escape');
    modal.selectPokemon(modal.team!.team_members[1]);
    await settle();
    expect(modal.isVisible).toBeTrue();
    expect(el<HTMLSelectElement>('#loadout-nature').value).toBe('jolly');
  });

  it('S16b: an applied change closes as success after the reread', async () => {
    await leaveUnconfirmed();
    await click(byId('team-resync-retry'));
    const applied = teamFixture([{ nature: 'jolly' }]);
    answer('GET', recreatedTeam(applied, applied.team_members));
    await settle();

    expect(query(root(), '#loadout-nature')).toBeNull();
    expect(text(el(byId('loadout-success')))).toBe('Cambios guardados.');
    expect(text(el(byId('loadout-nature-value')))).toContain('Alegre');
    expect(document.activeElement).toBe(el(byId('loadout-edit')));
    expect(all(root(), '.pokemon-tab').some(isDisabled)).toBeFalse();
  });

  it('S16b: an unapplied change is ready to retry and keeps fresh untouched values', async () => {
    await leaveUnconfirmed();
    await click(byId('team-resync-retry'));
    const changed = teamFixture([{ held_item: 'life-orb' }]);
    const fresh = recreatedTeam(changed, changed.team_members);
    answer('GET', fresh);
    await settle();

    expect(el<HTMLSelectElement>('#loadout-nature').value).toBe('jolly');
    expect(el<HTMLInputElement>('#loadout-item').value).toBe('Vidasfera');
    expect(document.activeElement).toBe(el(byId('loadout-save')));

    await click(byId('loadout-save'));
    answer('GET', fresh);
    const put = http.expectOne({ method: 'PUT', url: TEAM_URL });
    const [sent] = put.request.body.team_members;
    expect([sent.nature, sent.held_item]).toEqual(['jolly', 'life-orb']);
    put.flush(recreatedTeam(fresh, put.request.body.team_members));
    await settle();
    find(root(), byId('loadout-success'));
  });

  it('S16c: Escape closes the dialog and restores focus', async () => {
    await click('.team-card');
    pressKey(el('#team-detail-title'), 'Escape');
    await settle();
    expect(query(root(), '[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(opener());
  });

  it('S16c: Escape that cancels an inner editor keeps the dialog open', async () => {
    await click('.team-card');
    const editors: Array<[() => void, string]> = [
      [() => el(byId('loadout-edit')).click(), '#loadout-nature'],
      [() => modal.startEditingNickname(), '.nickname-edit-input'],
      [() => modal.startEditingLevel(), '.level-edit-input'],
    ];
    for (const [open, selector] of editors) {
      open();
      await settle();
      pressKey(el(selector), 'Escape');
      await settle();
      expect(query(root(), selector)).withContext(selector).toBeNull();
      expect(modal.isVisible).withContext(selector).toBeTrue();
    }

    await click(byId('loadout-edit'));
    pressKey(el('.btn-close'), 'Escape');
    expect(modal.isVisible).toBeTrue();
    await click(byId('loadout-cancel'));

    modal.startEditingMoves();
    await settle();
    pressKey(el('.btn-cancel-moves'), 'Escape');
    expect(modal.isVisible).toBeTrue();
  });

  it('S16c: Escape is ignored while saving or under a global notice', async () => {
    await click('.team-card');
    const notices = TestBed.inject(ModalService);
    notices.showInfo('Aviso');
    pressKey(el('#team-detail-title'), 'Escape');
    expect(modal.isVisible).toBeTrue();
    notices.hide();

    modal.startEditingLevel();
    modal.saveLevel();
    modal.cancelEditingLevel();
    pressKey(el('#team-detail-title'), 'Escape');
    expect(modal.isVisible).toBeTrue();
    http.expectOne(LEVEL_URL).flush({});
    notices.hide();
    await settle();

    await startSave();
    pressKey(el('#team-detail-title'), 'Escape');
    expect(modal.isVisible).toBeTrue();
    answer('PUT', teamFixture());
    await settle();
  });
});
