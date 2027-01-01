const SPRITE_ROOT =
  'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon';

/** Saved rows can omit the sprite; the footer and team list still need an image. */
export function spriteOrDefault(
  pokemonId: number,
  sprite: string | null | undefined,
): string {
  const stored = sprite?.trim();
  if (stored) {
    return stored;
  }
  return `${SPRITE_ROOT}/${pokemonId}.png`;
}
