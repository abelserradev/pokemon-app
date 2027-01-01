export const MOVE_SLOTS = ['move_1', 'move_2', 'move_3', 'move_4'] as const;

export type MoveSlot = (typeof MOVE_SLOTS)[number];

/** PATCH body: an omitted slot is kept and `null` clears it. */
export type MoveFields = Partial<Record<MoveSlot, string | null>>;

export type MoveSet = Record<MoveSlot, string | null>;

export function mapMoveSlots(
  read: (slot: MoveSlot, index: number) => string | null,
): MoveSet {
  return Object.fromEntries(
    MOVE_SLOTS.map((slot, index) => [slot, read(slot, index)]),
  ) as MoveSet;
}

export function toMoveDraft(member: MoveFields = {}): string[] {
  return MOVE_SLOTS.map((slot) => member[slot] ?? '');
}

// Every slot is sent, because the API keeps the ones left out.
export function toMovePatch(draft: readonly string[]): MoveSet {
  return mapMoveSlots((_slot, index) => {
    const move = draft[index].trim();
    return move === '' ? null : move;
  });
}

/** Copies only the moves, so other fields of a response never leak in. */
export function pickMoves(member: MoveFields): MoveSet {
  return mapMoveSlots((slot) => member[slot] ?? null);
}
