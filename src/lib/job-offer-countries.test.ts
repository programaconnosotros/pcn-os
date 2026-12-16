import { flagEmoji, offerCountries } from './job-offer-countries';

const codes = (location: string) => offerCountries(location).map(({ code }) => code);

describe('offerCountries', () => {
  it.each([
    ['San Francisco, CA, New York City, NY, Seattle, WA', ['US']],
    ['Austin, TX; New York, NY; Palo Alto, CA; Washington, DC', ['US']],
    ['London, UK, Remoto con viajes, San Francisco, CA', ['GB', 'US']],
    ['London, England, United Kingdom', ['GB']],
    ['Paris, France', ['FR']],
    ['Munich, Germany', ['DE']],
    ['Zürich, CH', ['CH']],
    ['Tokyo, Japan', ['JP']],
    ['Ontario, CAN', ['CA']],
    ['Monterrey, México', ['MX']],
    ['São Paulo, Brasil', ['BR']],
    ['São Paulo o Ciudad de México', ['BR', 'MX']],
    ['Montevideo y Argentina (híbrido)', ['UY', 'AR']],
    ['Argentina, Uruguay, Colombia', ['AR', 'UY', 'CO']],
    ['Remoto (Norteamérica)', ['US', 'CA']],
    ['New York (HQ), Miami, Remoto EE.UU. o Canadá', ['US', 'CA']],
    ['Remoto (Nueva Zelanda, Australia, Japón)', ['NZ', 'AU', 'JP']],
    ['Remoto (Japón, Singapur)', ['JP', 'SG']],
    ['Remoto (zona GMT) o híbrido en Cambridge, UK', ['GB']],
    ['Berlin, London', ['DE', 'GB']],
    ['Estados Unidos', ['US']],
    ['Rosario', ['AR']],
    ['Mar del Plata, Remoto', ['AR']],
  ])('%s → %j', (location, expected) => {
    expect(codes(location)).toEqual(expected);
  });

  it.each([
    ['Remoto (global)', ['global']],
    ['Remoto (EMEA)', ['europa']],
    ['Remoto (Europa o Norteamérica)', ['europa', 'US', 'CA']],
    ['Remoto (América)', ['america']],
    ['Remoto (Asia-Pacífico)', ['apac']],
  ])('%s → the region %j', (location, expected) => {
    expect(codes(location)).toEqual(expected);
  });

  it.each(['Sin especificar', 'Remoto', 'Latin America friendly team', ''])(
    'names no place in %j',
    (location) => {
      expect(offerCountries(location)).toEqual([]);
    },
  );

  it('names each country in Spanish', () => {
    expect(offerCountries('London, UK')).toEqual([
      { code: 'GB', name: 'Reino Unido', emoji: '🇬🇧' },
    ]);
  });
});

describe('flagEmoji', () => {
  it('builds the flag from the regional indicator letters', () => {
    expect(flagEmoji('AR')).toBe('🇦🇷');
    expect(flagEmoji('us')).toBe('🇺🇸');
  });
});
