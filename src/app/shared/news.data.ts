export interface NewsLink {
  readonly label: string;
  readonly pokemonId: number;
}

export interface NewsItem {
  readonly id: 'za' | 'champions' | 'pokopia';
  readonly title: string;
  readonly body: string;
  /** The first link also provides the card artwork. */
  readonly links: readonly [NewsLink, ...NewsLink[]];
  readonly sourceUrl: string;
}

const ARTWORK_BASE =
  'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork';

const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

/** Day the official sources below were last checked (ISO yyyy-mm-dd). */
export const NEWS_CHECKED_ON = '2026-12-30';

// Curated by hand from the official sites. PokeAPI version groups are not used
// to attribute megas to a game: they tag base-game megas as `mega-dimension`.
export const NEWS_ITEMS: readonly NewsItem[] = [
  {
    id: 'za',
    title: 'Leyendas Pokémon: Z-A y Megadimensión',
    body: 'La aventura transcurre en Ciudad Luminalia y recupera la megaevolución. El contenido descargable Megadimensión añade una historia posterior a la principal, con Mega-Raichu X y Mega-Raichu Y.',
    links: [
      { label: 'Mega-Raichu X', pokemonId: 10304 },
      { label: 'Mega-Raichu Y', pokemonId: 10305 },
    ],
    sourceUrl: 'https://legends.pokemon.com/es-es/dlc',
  },
  {
    id: 'champions',
    title: 'Pokémon Champions: reglamento M-D',
    body: 'Disponible en Nintendo Switch desde abril de 2026 y en móviles desde junio de 2026. El reglamento M-D de combates clasificatorios va del 2 de diciembre de 2026 al 3 de marzo de 2027 e incorpora, entre otras, a Mega-Latias y Mega-Latios.',
    links: [
      { label: 'Mega-Latias', pokemonId: 10062 },
      { label: 'Mega-Latios', pokemonId: 10063 },
    ],
    sourceUrl: 'https://champions-news.pokemon-home.com/es/page/878.html',
  },
  {
    id: 'pokopia',
    title: 'Pokémon Pokopia',
    body: 'Juegas como Ditto y construyes una vida nueva junto a los Pokémon. Su pase de expansión es un contenido descargable de pago disponible en Nintendo eShop.',
    links: [{ label: 'Ditto', pokemonId: 132 }],
    sourceUrl: 'https://pokopia.pokemon.com/es-es/',
  },
];

export function newsArtwork(item: NewsItem): string {
  return `${ARTWORK_BASE}/${item.links[0].pokemonId}.png`;
}

/**
 * Formats an ISO date as "30 de diciembre de 2026". Parsing the parts by hand
 * avoids the day shift `new Date('yyyy-mm-dd')` causes west of UTC.
 */
export function formatNewsDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    return isoDate;
  }
  const [year, month, day] = match.slice(1).map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
    return isoDate;
  }
  return `${day} de ${MONTHS[month - 1]} de ${year}`;
}
