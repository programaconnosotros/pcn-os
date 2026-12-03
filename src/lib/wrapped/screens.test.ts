import type { OpinionRow } from './opinions';
import { buildWrappedScreens, type WrappedInput, type WrappedScreen } from './screens';

const rows: OpinionRow[] = [{ name: 'Codex', stances: ['positiva', 'mixta'] }];

const input = (overrides: Partial<WrappedInput> = {}): WrappedInput => ({
  year: 2031,
  cutoff: '2031-10-02',
  events: {
    count: 2,
    photos: 5,
    rows: [{ title: 'Meetup Nº 010', place: 'Sede', date: '20 feb', photos: '5 fotos' }],
    more: 0,
  },
  mostAttended: {
    id: 'e1',
    coverPhotoId: null,
    flyerUrl: '/flyer.webp',
    name: 'Gran evento',
    date: '5 jun',
    place: 'UTN-FRT',
    registrations: 206,
    photos: 14,
  },
  coverUrl: 'https://cdn.test/cover.webp',
  talks: {
    count: 2,
    speakers: 2,
    events: 1,
    groups: [
      {
        title: 'Meetup · Sede',
        date: '20 feb',
        talks: [{ title: 'Charla', speakers: 'Ana' }],
      },
    ],
    more: 0,
  },
  conversations: {
    count: 10,
    voices: 4,
    days: 6,
    byMonth: [0, 3, 0, 0, 0, 0, 0, 0, 0, 7, 0, 0],
    peak: { month: 9, count: 7 },
    firstMonth: 1,
    lastMonth: 9,
    busiest: [{ title: 'La más concurrida', voices: 4 }],
  },
  topics: {
    total: 8,
    topicCount: 2,
    top10: [
      { name: 'ia', count: 5 },
      { name: 'testing', count: 3 },
    ],
    winner: { name: 'ia', count: 5 },
    currentPercent: 63,
    top3: [
      { name: 'ia', count: 5 },
      { name: 'testing', count: 3 },
    ],
    previous: { year: 2030, percent: 25, top3: [{ name: 'ia', count: 1 }] },
  },
  opinions: {
    count: 6,
    technologies: 2,
    byStance: { positiva: 3, mixta: 2, negativa: 1 },
    mostDiscussed: { names: ['Codex', 'Grok'], count: 3, rows: [...rows] },
    bestReceived: { name: 'Codex', favor: 3, mixed: 1, against: 0, total: 4, rows: [...rows] },
    mostDivided: { name: 'Grok', favor: 0, mixed: 2, against: 0, total: 2, rows: [...rows] },
    newThisYear: ['Codex', 'Grok'],
  },
  links: {
    links: 9,
    sites: 3,
    repos: 1,
    withLink: 4,
    conversations: 10,
    topSites: [{ site: 'github.com', count: 5 }],
    byMonth: [0, 4, 0, 0, 0, 0, 0, 0, 5, 0, 0, 0],
    peak: { month: 8, count: 5 },
  },
  consejos: {
    count: 8,
    authors: 3,
    days: 5,
    conversationsUntilCutoff: 10,
    withConsejo: 6,
    outOfTen: 6,
  },
  handWritten: 2,
  fortunes: [{ hash: 'abc1234', content: 'Un consejo', author: 'Ana', auto: true }],
  accounts: { newAccounts: 30, total: 100, provinces: 4 },
  repo: {
    commits: 50,
    mergedPrs: 5,
    contributors: 2,
    weekly: [1, 0, 3],
    stars: 7,
    forks: 1,
    language: '90,0% TypeScript',
    lines: '1.000',
  },
  ...overrides,
});

const kinds = (screens: WrappedScreen[]) => screens.map(({ kind }) => kind);
const screen = <K extends WrappedScreen['kind']>(screens: WrappedScreen[], kind: K) =>
  screens.find((candidate) => candidate.kind === kind) as Extract<WrappedScreen, { kind: K }>;

describe('buildWrappedScreens', () => {
  it('builds the twelve screens in order', () => {
    expect(kinds(buildWrappedScreens(input()))).toEqual([
      'portada',
      'eventos',
      'convocante',
      'charlas',
      'conversaciones',
      'temas',
      'opiniones',
      'links',
      'consejos',
      'comunidad',
      'repo',
      'cierre',
    ]);
  });

  it('skips the most attended screen when no event has registrations', () => {
    const screens = buildWrappedScreens(input({ mostAttended: null }));
    expect(screens).toHaveLength(11);
    expect(kinds(screens)).not.toContain('convocante');
  });

  it('gives each screen its command and heading, with the year it was asked for', () => {
    const screens = buildWrappedScreens(input());
    expect(screens.map(({ command, title }) => [command, title])).toEqual([
      [null, '// wrapped 2031'],
      ['eventos', '// eventos'],
      ['eventos', '// eventos'],
      ['charlas', '// charlas'],
      ['conversaciones', '// conversaciones'],
      ['temas', '// temas'],
      ['opiniones', '// opiniones'],
      ['links', '// links'],
      ['consejos', '// consejos'],
      ['comunidad', '// comunidad'],
      ['repo', '// repo'],
      ['resumen', null],
    ]);
    expect(screen(screens, 'portada').headline).toBe('El 2031 de la comunidad');
    expect(screen(screens, 'cierre').year).toBe(2031);
  });

  describe('the date note', () => {
    it('is on temas, opiniones, consejos, comunidad and cierre, worded for each', () => {
      const notes = Object.fromEntries(
        buildWrappedScreens(input()).map(({ kind, note }) => [kind, note]),
      );
      expect(notes).toEqual({
        portada: null,
        eventos: null,
        convocante: null,
        charlas: null,
        conversaciones: null,
        temas: '> datos hasta el 2 de octubre',
        opiniones: '> datos hasta el 2 de octubre',
        links: null,
        consejos: '> datos hasta el 2 de octubre',
        comunidad: '> consejos: datos hasta el 2 de octubre',
        repo: null,
        cierre: '> consejos y opiniones: datos hasta el 2 de octubre',
      });
    });

    it('is nowhere when the data is up to date', () => {
      const notes = buildWrappedScreens(input({ cutoff: null })).map(({ note }) => note);
      expect(notes.every((note) => note === null)).toBe(true);
    });
  });

  describe('eventos and the most attended', () => {
    it('words the headline in singular and plural', () => {
      const one = screen(
        buildWrappedScreens(input({ events: { ...input().events, count: 1, photos: 1 } })),
        'eventos',
      );
      expect([one.hero.label, one.photos.label]).toEqual(['evento organizado', 'foto']);
      const many = screen(buildWrappedScreens(input()), 'eventos');
      expect([many.hero.label, many.photos.label]).toEqual(['eventos organizados', 'fotos']);
    });

    it('says how many events are left past the rows', () => {
      const more = (n: number) =>
        screen(buildWrappedScreens(input({ events: { ...input().events, more: n } })), 'eventos')
          .more;
      expect(more(0)).toBeNull();
      expect(more(1)).toBe('+ 1 evento más');
      expect(more(3)).toBe('+ 3 eventos más');
    });

    it('writes the date and the place of the most attended, and leaves a missing place out', () => {
      const withPlace = screen(buildWrappedScreens(input()), 'convocante');
      expect(withPlace.meta).toBe('5 jun · UTN-FRT');
      expect(withPlace.stats.map(({ value, label }) => [value, label])).toEqual([
        [206, 'inscriptos'],
        [14, 'fotos'],
      ]);
      const noPlace = screen(
        buildWrappedScreens(input({ mostAttended: { ...input().mostAttended!, place: null } })),
        'convocante',
      );
      expect(noPlace.meta).toBe('5 jun');
    });

    it('keeps the photo only when there is one', () => {
      expect(screen(buildWrappedScreens(input()), 'convocante').photoUrl).toBe(
        'https://cdn.test/cover.webp',
      );
      expect(
        screen(buildWrappedScreens(input({ coverUrl: null })), 'convocante').photoUrl,
      ).toBeNull();
    });

    it('falls back to the flyer only when there is no cover photo', () => {
      expect(screen(buildWrappedScreens(input()), 'convocante').flyerUrl).toBeNull();
      expect(screen(buildWrappedScreens(input({ coverUrl: null })), 'convocante').flyerUrl).toBe(
        '/flyer.webp',
      );
      const bare = input({
        coverUrl: null,
        mostAttended: { ...input().mostAttended!, flyerUrl: null },
      });
      expect(screen(buildWrappedScreens(bare), 'convocante')).toMatchObject({
        photoUrl: null,
        flyerUrl: null,
      });
    });

    it('sets a long name smaller', () => {
      expect(screen(buildWrappedScreens(input()), 'convocante').nameSize).toBe('xl');
      const long = input({
        mostAttended: {
          ...input().mostAttended!,
          name: 'Café virtual: system design para entrevistas',
        },
      });
      expect(screen(buildWrappedScreens(long), 'convocante').nameSize).toBe('lg');
    });
  });

  describe('charlas', () => {
    it('says how many talks are left past the shown ones', () => {
      const more = screen(
        buildWrappedScreens(input({ talks: { ...input().talks, more: 2 } })),
        'charlas',
      ).more;
      expect(more).toBe('+ 2 charlas más');
    });

    it('writes zeros and shows no list for a year without talks', () => {
      const empty = screen(
        buildWrappedScreens(
          input({ talks: { count: 0, speakers: 0, events: 0, groups: [], more: 0 } }),
        ),
        'charlas',
      );
      expect(empty.hero).toEqual({ value: 0, label: 'charlas' });
      expect(empty.groups).toEqual([]);
      expect(empty.more).toBeNull();
    });
  });

  describe('conversaciones', () => {
    it('gives the months in order, with the peak', () => {
      const conv = screen(buildWrappedScreens(input()), 'conversaciones');
      expect(conv.chart?.bars.map(({ label }) => label)).toEqual([
        'ene',
        'feb',
        'mar',
        'abr',
        'may',
        'jun',
        'jul',
        'ago',
        'sep',
        'oct',
        'nov',
        'dic',
      ]);
      expect(conv.chart?.bars.filter(({ peak }) => peak).map(({ label }) => label)).toEqual([
        'oct',
      ]);
      expect(conv.chart?.ariaLabel).toBe('Conversaciones por mes en 2031');
      expect(conv.peak).toEqual({ month: 'octubre', count: 7 });
      expect(conv.range).toBe('de febrero a octubre');
      expect(conv.busiest).toEqual([{ title: 'La más concurrida', voices: '4 voces' }]);
    });

    it('leaves the range out with a single month, and the chart out without conversations', () => {
      const one = screen(
        buildWrappedScreens(
          input({
            conversations: { ...input().conversations, firstMonth: 3, lastMonth: 3 },
          }),
        ),
        'conversaciones',
      );
      expect(one.range).toBeNull();

      const none = screen(
        buildWrappedScreens(
          input({
            conversations: {
              count: 0,
              voices: 0,
              days: 0,
              byMonth: Array.from({ length: 12 }, () => 0),
              peak: null,
              firstMonth: null,
              lastMonth: null,
              busiest: [],
            },
          }),
        ),
        'conversaciones',
      );
      expect(none.chart).toBeNull();
      expect(none.peak).toBeNull();
      expect(none.range).toBeNull();
      expect(none.busiest).toEqual([]);
    });
  });

  describe('temas', () => {
    it('compares the winner with the year before and lists both tops', () => {
      const temas = screen(buildWrappedScreens(input()), 'temas');
      expect(temas.hero).toEqual({ value: 'ia', label: 'el tema del año' });
      expect(temas.stats).toEqual([
        { value: 5, label: 'de 8 consejos' },
        { value: 2, label: 'temas' },
      ]);
      expect(temas.comparison).toEqual({
        heading: 'consejos que hablan de ia',
        from: { value: '25%', label: '2030' },
        to: { value: '63%', label: '2031' },
      });
      expect(temas.tops?.previous?.heading).toBe('top 2030');
      expect(temas.tops?.current.heading).toBe('top 2031');
      expect(temas.chart?.ariaLabel).toBe('Consejos por tema en 2031');
    });

    it('drops the comparison and the old top when the year before has no consejos', () => {
      const temas = screen(
        buildWrappedScreens(input({ topics: { ...input().topics, previous: null } })),
        'temas',
      );
      expect(temas.comparison).toBeNull();
      expect(temas.tops?.previous).toBeNull();
      expect(temas.tops?.current.rows).toHaveLength(2);
    });

    it('has no topic, chart or tops for a year without consejos', () => {
      const temas = screen(
        buildWrappedScreens(
          input({
            topics: {
              total: 0,
              topicCount: 0,
              top10: [],
              winner: null,
              currentPercent: 0,
              top3: [],
              previous: null,
            },
          }),
        ),
        'temas',
      );
      expect(temas.hero).toBeNull();
      expect(temas.chart).toBeNull();
      expect(temas.tops).toBeNull();
      expect(temas.stats.map(({ value }) => value)).toEqual([0, 0]);
      expect(
        screen(
          buildWrappedScreens(input({ topics: { ...input().topics, winner: null } })),
          'cierre',
        ).theme,
      ).toBeNull();
    });

    it('names the topic of the year on the cierre', () => {
      expect(screen(buildWrappedScreens(input()), 'cierre').theme).toBe('ia');
    });
  });

  describe('opiniones', () => {
    it('words the three cards, tied technologies included', () => {
      const { cards } = screen(buildWrappedScreens(input()), 'opiniones');
      expect(cards.map(({ heading, name, detail }) => [heading, name, detail])).toEqual([
        ['las más discutidas', 'Codex y Grok', '3 momentos cada una'],
        ['la mejor recibida', 'Codex', '3 a favor, 1 dividido, 0 en contra'],
        ['la que más dividió', 'Grok', '2 dividido de 2'],
      ]);
    });

    it('words a single most discussed technology without "cada una"', () => {
      const single = screen(
        buildWrappedScreens(
          input({
            opinions: {
              ...input().opinions,
              mostDiscussed: { names: ['Codex'], count: 1, rows: [...rows] },
            },
          }),
        ),
        'opiniones',
      );
      expect(single.cards[0].detail).toBe('1 momento');
    });

    it('resolves the colors and names of the stances and the squares of each row', () => {
      const opiniones = screen(buildWrappedScreens(input()), 'opiniones');
      expect(opiniones.stance?.ariaLabel).toBe('3 a favor, 2 dividido, 1 en contra');
      expect(opiniones.stance?.parts.map(({ color }) => color)).toEqual([
        '#04f4be',
        '#fbbf24',
        '#f87171',
      ]);
      expect(opiniones.cards[1].rows[0]).toEqual({
        name: 'Codex',
        ariaLabel: 'Codex en 2031: 1 a favor, 1 dividido, 0 en contra',
        colors: ['#04f4be', '#fbbf24'],
      });
      expect(opiniones.legend.map(({ label }) => label)).toEqual([
        'a favor',
        'dividido',
        'en contra',
      ]);
    });

    it('lists the new technologies and leaves cards and line out when there is nothing', () => {
      expect(screen(buildWrappedScreens(input()), 'opiniones').newThisYear).toBe('Codex, Grok');
      const empty = screen(
        buildWrappedScreens(
          input({
            opinions: {
              count: 0,
              technologies: 0,
              byStance: { positiva: 0, mixta: 0, negativa: 0 },
              mostDiscussed: null,
              bestReceived: null,
              mostDivided: null,
              newThisYear: [],
            },
          }),
        ),
        'opiniones',
      );
      expect(empty.cards).toEqual([]);
      expect(empty.newThisYear).toBeNull();
      expect(empty.stance).toBeNull();
      expect(empty.legend).toEqual([]);
      expect(empty.hero.value).toBe(0);
    });
  });

  describe('links', () => {
    it('words the summary and the peak', () => {
      const links = screen(buildWrappedScreens(input()), 'links');
      expect(links.summary).toEqual({ count: '4 de 10', rest: 'conversaciones traían un link' });
      expect(links.monthly?.peakMonth).toBe('septiembre');
      expect(links.monthly?.labels).toEqual([
        'e',
        'f',
        'm',
        'a',
        'm',
        'j',
        'j',
        'a',
        's',
        'o',
        'n',
        'd',
      ]);
      expect(links.sites?.ariaLabel).toBe('Links compartidos por sitio en 2031');
    });

    it('leaves out the summary, sites and months for a year without conversations', () => {
      const links = screen(
        buildWrappedScreens(
          input({
            links: {
              links: 0,
              sites: 0,
              repos: 0,
              withLink: 0,
              conversations: 0,
              topSites: [],
              byMonth: Array.from({ length: 12 }, () => 0),
              peak: null,
            },
          }),
        ),
        'links',
      );
      expect(links.summary).toBeNull();
      expect(links.sites).toBeNull();
      expect(links.monthly).toBeNull();
    });
  });

  describe('consejos', () => {
    it('says how many were written by hand, and nothing about it when none were', () => {
      expect(screen(buildWrappedScreens(input()), 'consejos').origin).toBe(
        'salidos de conversaciones · + 2 escritos a mano',
      );
      expect(screen(buildWrappedScreens(input({ handWritten: 1 })), 'consejos').origin).toBe(
        'salidos de conversaciones · + 1 escrito a mano',
      );
      expect(screen(buildWrappedScreens(input({ handWritten: 0 })), 'consejos').origin).toBe(
        'salidos de conversaciones',
      );
    });

    it('gives how many in ten and the three boxes', () => {
      const { ofTen } = screen(buildWrappedScreens(input()), 'consejos');
      expect(ofTen?.value).toBe(6);
      expect(ofTen?.boxes.map(({ value, label }) => [value, label])).toEqual([
        [10, 'conversaciones'],
        [6, 'con algún consejo'],
        [8, 'consejos'],
      ]);
    });

    it('carries the quotes, none when there are none, and no "in ten" without consejos', () => {
      expect(screen(buildWrappedScreens(input()), 'consejos').fortunes).toHaveLength(1);
      const empty = screen(
        buildWrappedScreens(
          input({
            fortunes: [],
            consejos: {
              count: 0,
              authors: 0,
              days: 0,
              conversationsUntilCutoff: 10,
              withConsejo: 0,
              outOfTen: 0,
            },
          }),
        ),
        'consejos',
      );
      expect(empty.fortunes).toEqual([]);
      expect(empty.ofTen).toBeNull();
    });
  });

  describe('comunidad, repo and cierre', () => {
    it('words the people blocks in singular and plural', () => {
      const many = screen(buildWrappedScreens(input()), 'comunidad');
      expect(many.blocks.map(({ label }) => label)).toEqual([
        'voces en las conversaciones',
        'con algún consejo',
        'dieron una charla',
      ]);
      const one = screen(
        buildWrappedScreens(
          input({
            conversations: { ...input().conversations, voices: 1 },
            talks: { ...input().talks, speakers: 1 },
          }),
        ),
        'comunidad',
      );
      expect(one.blocks.map(({ label }) => label)).toEqual([
        'voz en las conversaciones',
        'con algún consejo',
        'dio una charla',
      ]);
    });

    it('writes the repo year, the weeks and the line about the code', () => {
      const repo = screen(buildWrappedScreens(input()), 'repo');
      expect(repo.hero).toEqual({ value: 50, label: 'commits en 2031' });
      expect(repo.weekly).toEqual({
        ariaLabel: 'Commits por semana en 2031',
        heading: 'commits por semana · 2031',
        values: [1, 0, 3],
      });
      expect(repo.rows.map(({ label }) => label)).toEqual([
        '// commits',
        '// PRs mergeadas',
        '// colaboradores',
      ]);
      expect(repo.codeLine).toBe('90,0% TypeScript · 1.000 líneas de código');
    });

    it('drops the weeks and the code line the snapshot cannot back', () => {
      const repo = screen(
        buildWrappedScreens(
          input({ repo: { ...input().repo, weekly: [], language: null, lines: null } }),
        ),
        'repo',
      );
      expect(repo.weekly).toBeNull();
      expect(repo.codeLine).toBeNull();
      const onlyLanguage = screen(
        buildWrappedScreens(input({ repo: { ...input().repo, lines: null } })),
        'repo',
      );
      expect(onlyLanguage.codeLine).toBe('90,0% TypeScript');
    });

    it('sums up the year on the cierre', () => {
      const cierre = screen(buildWrappedScreens(input()), 'cierre');
      expect(cierre.name).toBe('programaConNosotros');
      expect(cierre.grid.map(({ value, label }) => [value, label])).toEqual([
        [2, 'eventos organizados'],
        [2, 'charlas'],
        [10, 'conversaciones'],
        [8, 'consejos'],
        [6, 'opiniones'],
        [9, 'links compartidos'],
        [30, 'cuentas nuevas'],
        [4, 'voces'],
      ]);
    });
  });

  it('writes no year of its own: another year changes every year in the screens', () => {
    const text = JSON.stringify(buildWrappedScreens(input({ year: 2044 })));
    expect(text).toContain('2044');
    expect(text).not.toContain('2026');
  });

  it('carries only worded numbers and texts, never a database field', () => {
    const text = JSON.stringify(buildWrappedScreens(input()));
    for (const forbidden of ['speakerPhone', 'discountCode', 'email', 'jobTitle', 'coverPhotoId']) {
      expect(text).not.toContain(forbidden);
    }
  });
});
