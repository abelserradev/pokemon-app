const PROTECTED_PATHS = new Set(['/equipo', '/entrenamiento', '/equipos']);
const TEAM_POKEMON_NAME = /^[a-z0-9-]+$/;

// Only the three signed-in routes may come back after login. Anything else,
// including an absolute URL, would turn the query param into an open redirect.
// /equipo may keep ?pokemon=<name> so the detail link still selects that Pokemon
// after the login bounce. A name outside [a-z0-9-]+ is rejected, not stripped.
export function protectedReturnUrl(raw: string | null | undefined): string | null {
  if (!raw) {
    return null;
  }

  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('://')) {
    return null;
  }

  const withoutHash = raw.split('#')[0];
  const queryAt = withoutHash.indexOf('?');
  const path = queryAt === -1 ? withoutHash : withoutHash.slice(0, queryAt);
  const query = queryAt === -1 ? '' : withoutHash.slice(queryAt + 1);

  if (!PROTECTED_PATHS.has(path)) {
    return null;
  }

  if (!query) {
    return path;
  }

  if (path !== '/equipo') {
    return null;
  }

  const params = new URLSearchParams(query);
  const keys = Array.from(params.keys());
  if (keys.length !== 1 || keys[0] !== 'pokemon') {
    return null;
  }

  const pokemonName = params.get('pokemon') || '';
  if (!TEAM_POKEMON_NAME.test(pokemonName)) {
    return null;
  }

  return `/equipo?pokemon=${pokemonName}`;
}

export function loginQueryFor(url: string): { returnUrl: string } | undefined {
  const safe = protectedReturnUrl(url);
  return safe ? { returnUrl: safe } : undefined;
}
