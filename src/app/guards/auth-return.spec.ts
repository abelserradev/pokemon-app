import { loginQueryFor, protectedReturnUrl } from './auth-return';

describe('auth-return S5m pokemon query on login return', () => {
  it('S5m: /equipo?pokemon=pikachu stays a valid return including the query', () => {
    expect(protectedReturnUrl('/equipo?pokemon=pikachu')).toBe('/equipo?pokemon=pikachu');
  });

  it('S5m: hyphenated names such as venusaur-mega remain a valid pokemon query', () => {
    expect(protectedReturnUrl('/equipo?pokemon=venusaur-mega')).toBe(
      '/equipo?pokemon=venusaur-mega'
    );
  });

  it('S5m: a pokemon query that is not [a-z0-9-]+ is not used as login return', () => {
    expect(protectedReturnUrl('/equipo?pokemon=Pikachu')).toBeNull();
    expect(protectedReturnUrl('/equipo?pokemon=pika chu')).toBeNull();
    expect(protectedReturnUrl('/equipo?pokemon=pikachu!')).toBeNull();
  });

  it('S5m: an absolute URL is rejected even when it carries a pokemon query', () => {
    expect(protectedReturnUrl('https://evil.example/equipo?pokemon=pikachu')).toBeNull();
    expect(loginQueryFor('https://evil.example/equipo?pokemon=pikachu')).toBeUndefined();
  });

  it('S5m: login return stays limited to /equipo, /entrenamiento and /equipos', () => {
    expect(protectedReturnUrl('/home?pokemon=pikachu')).toBeNull();
    expect(protectedReturnUrl('/pokemon/25')).toBeNull();
    expect(protectedReturnUrl('/entrenamiento')).toBe('/entrenamiento');
    expect(protectedReturnUrl('/equipos')).toBe('/equipos');
  });
});
