import { moves } from '../testing/active-team.fixtures';
import {
  MOVE_SLOTS,
  mapMoveSlots,
  pickMoves,
  toMoveDraft,
  toMovePatch,
} from './move-slots';

describe('move-slots', () => {
  it('lists the four slots in order', () => {
    expect(MOVE_SLOTS).toEqual(['move_1', 'move_2', 'move_3', 'move_4']);
  });

  it('maps every slot with its key and index', () => {
    expect(mapMoveSlots((slot, index) => `${slot}:${index}`)).toEqual(
      moves('move_1:0', 'move_2:1', 'move_3:2', 'move_4:3'),
    );
  });

  it('drafts four texts, blank for null and missing slots', () => {
    expect(toMoveDraft({ move_1: 'surf', move_2: null, move_3: '' })).toEqual(
      ['surf', '', '', ''],
    );
    expect(toMoveDraft()).toEqual(['', '', '', '']);
  });

  it('patches every slot trimmed, with null for blank ones', () => {
    expect(toMovePatch(['  surf ', '', '   ', 'rest'])).toEqual(
      moves('surf', null, null, 'rest'),
    );
  });

  it('picks only the moves and keeps empty strings', () => {
    const member = { nickname: 'Chispa', move_1: 'surf', move_2: '' };
    expect(pickMoves(member)).toEqual(moves('surf', '', null, null));
  });
});
