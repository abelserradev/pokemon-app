import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import {
  byId,
  find,
  isDisabled,
  query,
  setValue,
  testProviders,
  text,
  tick,
} from '../../testing/dom.fixtures';
import {
  MemberPayload,
  TEAM_ID,
  asTeam,
  recreatedTeam,
  teamFixture,
} from '../../testing/team.fixtures';
import { MemberLoadoutComponent } from './member-loadout';

const TEAM_URL = `${environment.apiUrl}/pokemon/teams/${TEAM_ID}`;

describe('MemberLoadoutComponent', () => {
  let fixture: ComponentFixture<MemberLoadoutComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: testProviders() });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MemberLoadoutComponent);
  });

  afterEach(() => http.verify());

  const root = () => fixture.nativeElement as HTMLElement;
  const el = <T extends HTMLElement = HTMLElement>(selector: string) =>
    find<T>(root(), selector);

  async function mount(overrides: Partial<MemberPayload> = {}) {
    const team = teamFixture([overrides]);
    fixture.componentRef.setInput('teamId', TEAM_ID);
    fixture.componentRef.setInput('member', asTeam(team).team_members[0]);
    await tick(fixture);
    return team;
  }

  async function click(name: string) {
    el(byId(`loadout-${name}`)).click();
    await tick(fixture);
  }

  async function fill(selector: string, value: string) {
    setValue(el<HTMLInputElement>(selector), value);
    await tick(fixture);
  }

  const canSave = () => !isDisabled(el(byId('loadout-save')));

  it('S13.1: blank stored values read as absent and stay untouched', async () => {
    const team = await mount({ nature: '', held_item: '' });
    expect(text(el(byId('loadout-nature-value')))).toBe('Sin naturaleza');
    expect(text(el(byId('loadout-item-value')))).toBe('Sin objeto');

    await click('edit');
    await fill('#loadout-nature', 'calm');
    await click('save');
    http.expectOne({ method: 'GET', url: TEAM_URL }).flush(team);
    const put = http.expectOne({ method: 'PUT', url: TEAM_URL });
    expect(put.request.body.team_members[0].held_item).toBe('');
    put.flush(recreatedTeam(team, put.request.body.team_members));
  });

  it('S13.12: an equivalent spelling of the same item is not a change', async () => {
    await mount();
    await click('edit');
    await fill('#loadout-item', 'light-ball');
    expect(canSave()).toBeFalse();
    await fill('#loadout-item', 'Restos');
    expect(canSave()).toBeTrue();
  });

  it('S13.11: a lock raised while editing blocks saving', async () => {
    await mount();
    await click('edit');
    await fill('#loadout-nature', 'calm');
    fixture.componentRef.setInput('locked', true);
    await tick(fixture);

    expect(canSave()).toBeFalse();
    el('form').dispatchEvent(new Event('submit', { cancelable: true }));
    http.expectNone(TEAM_URL);
  });

  it('S13.8: after a failure focus returns to the save button', async () => {
    await mount();
    await click('edit');
    await fill('#loadout-nature', 'calm');
    await click('save');
    http.expectOne(TEAM_URL).flush({}, { status: 500, statusText: 'Error' });
    await tick(fixture);
    expect(document.activeElement).toBe(el(byId('loadout-save')));
  });

  it('S13.7: after saving focus returns to the edit button', async () => {
    const team = await mount();
    await click('edit');
    await fill('#loadout-nature', 'calm');
    await click('save');
    http.expectOne({ method: 'GET', url: TEAM_URL }).flush(team);
    const put = http.expectOne({ method: 'PUT', url: TEAM_URL });
    put.flush(recreatedTeam(team, put.request.body.team_members));
    await tick(fixture);

    expect(query(root(), 'form')).toBeNull();
    expect(document.activeElement).toBe(el(byId('loadout-edit')));
  });
});
