const PROTECTED_PATHS = new Set(['/equipo', '/entrenamiento', '/equipos']);

// Only the three signed-in routes may come back after login. Anything else,
// including an absolute URL, would turn the query param into an open redirect.
export function protectedReturnUrl(raw: string | null | undefined): string | null {
  if (!raw) {
    return null;
  }

  const path = raw.split('?')[0].split('#')[0];
  if (!path.startsWith('/') || path.startsWith('//') || raw.includes('://')) {
    return null;
  }

  return PROTECTED_PATHS.has(path) ? path : null;
}

export function loginQueryFor(url: string): { returnUrl: string } | undefined {
  const safe = protectedReturnUrl(url);
  return safe ? { returnUrl: safe } : undefined;
}
