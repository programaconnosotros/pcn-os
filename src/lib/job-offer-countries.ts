import { normalize } from '@/lib/search-highlight';

export interface OfferCountry {
  /** ISO 3166-1 alpha-2 (`US`), or a region's id (`europa`). */
  code: string;
  /** In Spanish, for the flag's label. */
  name: string;
  /** The country's flag, or a globe turned to the region. */
  emoji: string;
}

/** The flag emoji for an ISO code: two regional indicator letters. */
export const flagEmoji = (code: string) =>
  String.fromCodePoint(...[...code.toUpperCase()].map((letter) => 0x1f1a5 + letter.charCodeAt(0)));

/**
 * How each country shows up in an offer's location, which is free text: "San Francisco, CA, New
 * York City, NY", "London, UK", "Montevideo y Argentina (híbrido)", "Remoto (Norteamérica)"...
 * Matched on the normalized text (lowercase, no accents) as whole words.
 */
const COUNTRIES: (Omit<OfferCountry, 'emoji'> & { pattern: RegExp })[] = [
  {
    code: 'US',
    name: 'Estados Unidos',
    pattern:
      /\b(ee\.?\s?uu\.?|estados unidos|usa|united states|norteamerica|san francisco|new york|nueva york|seattle|palo alto|austin|washington|miami|boston|chicago|los angeles|mountain view|menlo park|(ca|ny|wa|tx|dc|ma|il|fl)$)/,
  },
  {
    code: 'CA',
    name: 'Canadá',
    pattern: /\b(canada|norteamerica|ontario|toronto|vancouver|montreal|can$)/,
  },
  {
    code: 'GB',
    name: 'Reino Unido',
    pattern: /\b(reino unido|united kingdom|uk|england|inglaterra|london|londres|cambridge)\b/,
  },
  { code: 'IE', name: 'Irlanda', pattern: /\b(irlanda|ireland|dublin)\b/ },
  { code: 'FR', name: 'Francia', pattern: /\b(francia|france|paris)\b/ },
  { code: 'DE', name: 'Alemania', pattern: /\b(alemania|germany|munich|munchen|berlin)\b/ },
  { code: 'CH', name: 'Suiza', pattern: /\b(suiza|switzerland|zurich|ch)\b/ },
  { code: 'NL', name: 'Países Bajos', pattern: /\b(paises bajos|netherlands|amsterdam)\b/ },
  { code: 'ES', name: 'España', pattern: /\b(espana|spain|madrid|barcelona)\b/ },
  { code: 'PT', name: 'Portugal', pattern: /\b(portugal|lisboa|lisbon)\b/ },
  { code: 'PL', name: 'Polonia', pattern: /\b(polonia|poland|varsovia|warsaw)\b/ },
  { code: 'IL', name: 'Israel', pattern: /\b(israel|tel aviv)\b/ },
  { code: 'IN', name: 'India', pattern: /\b(india|bangalore|bengaluru)\b/ },
  { code: 'JP', name: 'Japón', pattern: /\b(japon|japan|tokyo|tokio)\b/ },
  { code: 'SG', name: 'Singapur', pattern: /\b(singapur|singapore)\b/ },
  { code: 'AU', name: 'Australia', pattern: /\b(australia|sydney|melbourne)\b/ },
  { code: 'NZ', name: 'Nueva Zelanda', pattern: /\b(nueva zelanda|new zealand)\b/ },
  { code: 'MX', name: 'México', pattern: /\b(mexico|monterrey|guadalajara)\b/ },
  { code: 'BR', name: 'Brasil', pattern: /\b(brasil|brazil|sao paulo)\b/ },
  {
    code: 'AR',
    name: 'Argentina',
    pattern:
      /\b(argentina|buenos aires|caba|cordoba|rosario|mendoza|la plata|mar del plata|tucuman|salta|neuquen|bahia blanca|santa fe)\b/,
  },
  { code: 'UY', name: 'Uruguay', pattern: /\b(uruguay|montevideo)\b/ },
  { code: 'CL', name: 'Chile', pattern: /\bchile\b/ },
  { code: 'CO', name: 'Colombia', pattern: /\b(colombia|bogota|medellin)\b/ },
  { code: 'PE', name: 'Perú', pattern: /\b(peru|lima)\b/ },
];

/** Remote offers that only name a part of the world: a globe turned to it. */
const REGIONS: (OfferCountry & { pattern: RegExp })[] = [
  {
    code: 'global',
    name: 'Todo el mundo',
    emoji: '🌐',
    pattern: /\b(global|worldwide|anywhere)\b/,
  },
  { code: 'europa', name: 'Europa', emoji: '🌍', pattern: /\b(europa|europe|emea)\b/ },
  { code: 'america', name: 'América', emoji: '🌎', pattern: /\b(america|latam|latinoamerica)$/ },
  { code: 'apac', name: 'Asia-Pacífico', emoji: '🌏', pattern: /\b(asia|apac)\b/ },
];

const PLACES = [
  ...COUNTRIES.map((country) => ({ ...country, emoji: flagEmoji(country.code) })),
  ...REGIONS,
];

/**
 * The countries (and regions) an offer's location names, in the order it names them, each once. Each part
 * between commas, semicolons, "o" or "y" is matched on its own, so a state code like "CA" only
 * counts at the end of a part ("San Francisco, CA") and not as a word in a sentence.
 */
export function offerCountries(location: string): OfferCountry[] {
  const parts = normalize(location)
    .split(/[,;()/]|\s+(?:o|y|or|and)\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

  const found = new Map<string, OfferCountry & { at: number }>();
  parts.forEach((part, at) => {
    for (const { code, name, emoji, pattern } of PLACES) {
      if (!found.has(code) && pattern.test(part)) found.set(code, { code, name, emoji, at });
    }
  });
  return [...found.values()]
    .sort((a, b) => a.at - b.at)
    .map(({ code, name, emoji }) => ({ code, name, emoji }));
}
