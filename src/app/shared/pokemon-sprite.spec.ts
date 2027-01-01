import { spriteOrDefault } from './pokemon-sprite';

describe('spriteOrDefault', () => {
  it('V3: keeps a stored sprite url', () => {
    expect(spriteOrDefault(25, 'https://cdn.example/pikachu.png')).toBe(
      'https://cdn.example/pikachu.png',
    );
  });

  it('V3: builds the PokeAPI sprite when the stored url is missing', () => {
    expect(spriteOrDefault(25, null)).toBe(
      'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/25.png',
    );
    expect(spriteOrDefault(1, '  ')).toContain('/sprites/pokemon/1.png');
  });
});
