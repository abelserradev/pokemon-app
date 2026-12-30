import {
  capitalize,
  itemName,
  knownItemName,
  readableName,
  titleName,
} from './pokeapi-names';

describe('pokeapi-names', () => {
  it('S9.6: capitalize keeps hyphens like the titlecase pipe', () => {
    expect(capitalize('mr-mime')).toBe('Mr-mime');
    expect(capitalize('')).toBe('');
  });

  it('S9.10: readableName capitalizes only the first letter', () => {
    expect(readableName('auspicious-armor')).toBe('Auspicious armor');
  });

  it('S11.2: titleName capitalizes every word', () => {
    expect(titleName('mewtwonite-x')).toBe('Mewtwonite X');
  });

  it('S9.1: known items use their Spanish name and others stay readable', () => {
    expect(itemName('thunder-stone')).toBe('Piedra Trueno');
    expect(itemName('whipped-dream')).toBe('Dulce de Nata');
    expect(itemName('tart-apple')).toBe('Tart apple');
    expect(knownItemName('constructor')).toBeUndefined();
  });
});
