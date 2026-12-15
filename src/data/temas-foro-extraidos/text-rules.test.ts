import type { Member } from '@/data/whatsapp-conversations/members';
import { textProblems } from './text-rules';

// What the title and the text of an extracted thread have to be (text-rules.ts): plain prose the
// forum shows as written, with no member named and no link its conversation doesn't have.

const members: Member[] = [
  { name: 'Facundo Padilla' },
  { name: 'Facundo García Martoni', aliases: ['García Martoni'] },
  { name: 'Leonel Pérez' },
  { name: 'Franco Perez' },
  { name: 'Agustín Sánchez' },
  { name: 'Iñaki García' },
];
const essay = 'https://darioamodei.com/essay/machines-of-loving-grace';
const k6 = 'https://k6.io/';
const links = [essay, k6];

const problems = (text: string, over: Partial<Parameters<typeof textProblems>[0]> = {}) =>
  textProblems({ text, links, members, ...over });

const CHARACTERS = 'tiene caracteres fuera de los permitidos: ';
const MARKDOWN = 'tiene Markdown: el foro no lo mostraría tal como está escrito';
const LINK = 'tiene un link que no está entre los de su conversación: ';
const DESCRIPTION =
  'tiene ` * _ > # o [texto](destino): la descripción del tema lo mostraría cambiado';
const ADDRESS = 'tiene una dirección con "://" o "www." que el foro no publica como link';

describe('textProblems', () => {
  it.each([
    'Vengo probando Bun en producción y me funcionó.\n\n¿A alguien le pasó lo mismo?',
    'Uso Next.js/React, Node.js y ASP.NET con CI/CD: 24/7, al 50 % y por $20/mes.',
    'Uso external-reference, 2 + 3 = 6 con a[0] (o b) y chalk@5.6.1 & co.',
    '“Hola” — dije… ¡qué bueno! «Sí», a 20 °C → listo – ‘ok’, por 10 €.',
    'Para ser franco, no me convenció, y leo poco sobre eso.',
    'Mañana pruebo un enfoque naïf, a lo Ñandú.',
    '',
  ])('accepts plain prose: %j', (text) => {
    expect(problems(text, { members: [] })).toEqual([]);
  });

  describe('characters', () => {
    it('rejects emojis, whatever they are made of', () => {
      expect(problems('Vengo probando algo \u{1F680}')).toEqual([`${CHARACTERS}U+1F680`]);
      expect(problems('Me encanta \u2764\uFE0F')).toEqual([`${CHARACTERS}U+2764, U+FE0F`]);
      expect(problems('Paso 1\uFE0F\u20E3')).toEqual([`${CHARACTERS}U+FE0F, U+20E3`]);
    });

    it('rejects what could hide a name: invisible characters and other alphabets', () => {
      expect(problems('Como decía Leo\u200Bnel Pérez.')).toEqual([`${CHARACTERS}U+200B`]);
      expect(problems('Como decía Leonel\u00A0Pérez.')).toEqual([`${CHARACTERS}U+00A0`]);
      expect(problems('Le funcio\u034Fnó.')).toEqual([`${CHARACTERS}U+034F`]);
      // A Cyrillic "e" (U+0435) and a fullwidth "L" (U+FF2C).
      expect(problems('Como decía L\u0435onel Pérez.')).toEqual([`${CHARACTERS}U+0435`]);
      expect(problems('Como decía \uFF2Ceonel Pérez.')).toEqual([`${CHARACTERS}U+FF2C`]);
    });

    it('rejects look-alikes that normalization turns into an ordinary character', () => {
      // The Kelvin sign, the Greek question mark and the Greek varia: "K", ";" and "`".
      expect(problems('Uso \u212Aubernetes.')).toEqual([`${CHARACTERS}U+212A`]);
      expect(problems('Hola\u037E chau.')).toEqual([`${CHARACTERS}U+037E`]);
      expect(problems('Uso \u1FEFpnpm.')).toEqual([`${CHARACTERS}U+1FEF`]);
    });

    it('rejects a look-alike of an accented letter that normalization replaces', () => {
      // The Angstrom sign: NFC turns it into "Å".
      expect(problems('Mide 3 \u212B.')).toEqual([`${CHARACTERS}U+212B`]);
      expect(problems('Mide 3 \u00C5.')).toEqual([]);
    });

    it('rejects a sign that decomposes into an allowed one and a mark', () => {
      // U+219B is an arrow and a stroke: "→" and U+0338.
      expect(problems('a \u219B b')).toEqual([`${CHARACTERS}U+219B`]);
    });

    it('rejects an accent written as a separate mark', () => {
      expect(problems('Probe\u0301 Bun y anduvo.')).toEqual([`${CHARACTERS}U+0301`]);
    });

    it('rejects tabs, carriage returns and symbols out of the list, each one once', () => {
      expect(problems('a\tb\tc')).toEqual([`${CHARACTERS}U+0009`]);
      expect(problems('a\r\nb')).toEqual([`${CHARACTERS}U+000D`]);
      expect(problems('Claude™')).toEqual([`${CHARACTERS}U+2122`]);
    });

    it('checks nothing else while there is one', () => {
      expect(problems(`**Leonel** \u{1F680} https://otro.com/x`)).toEqual([`${CHARACTERS}U+1F680`]);
    });
  });

  it('rejects blank space at the start or the end, which the forum form would trim', () => {
    for (const text of [
      ' Hola, vengo probando Bun.',
      'Vengo probando Bun.\n',
      'Vengo probando Bun. ',
    ]) {
      expect(problems(text)).toEqual(['tiene espacios o saltos de línea al principio o al final']);
    }
  });

  describe('Markdown', () => {
    it.each([
      'Uso **Bun** en producción.',
      'Uso _Bun_ en producción.',
      'Uso *Bun* en producción.',
      'Uso `pnpm` siempre.',
      'Miren:\n```\npnpm i\n```',
      'Opciones:\n- una\n- dos',
      '1. una\n2. dos',
      '# Hola',
      '> Una cita',
      'Arriba\n---\nAbajo',
      `Leí [el ensayo](${essay}).`,
      `Leí [${essay}](${essay}).`,
    ])('rejects what the forum would not show as written: %j', (text) => {
      expect(problems(text)).toEqual([MARKDOWN]);
    });

    it('checks nothing else while there is some', () => {
      expect(problems('Como decía **Leonel** en https://otro.com/x')).toEqual([MARKDOWN]);
    });
  });

  // plainText changes them: see the top of text-rules.ts.
  describe('what the description of the thread would change', () => {
    it.each([
      'Uso C# hace rato.',
      'Uso node_modules y external_reference.',
      'Es 2 * 3, y a > b.',
      'Como decía Leo_nel ayer.',
      'Como decía Leo>nel ayer.',
      'Uso ``` para abrir un bloque.',
      // Links the forum doesn't make, left as text on the page.
      'Leí [la guía](/guias) ayer.',
      'Leí [la guía](guias/next) ayer.',
    ])('rejects it: %j', (text) => {
      expect(problems(text)).toEqual([DESCRIPTION]);
    });

    it('rejects it also inside a shared link', () => {
      for (const link of [
        'https://www.youtube.com/watch?v=HIJL_nYCTQo',
        'https://nextjs.org/docs#x',
      ]) {
        expect(problems(`Miren ${link} y me cuentan.`, { links: [link] })).toEqual([DESCRIPTION]);
      }
    });

    it('checks nothing else while there is some', () => {
      expect(problems('Leonel usa C# en https://otro.com/x')).toEqual([DESCRIPTION]);
    });
  });

  describe('links', () => {
    it('accepts the links of the conversation, with the punctuation of the sentence around', () => {
      for (const text of [
        `Leí este ensayo: ${essay}\n\nLo recomiendo.`,
        `Leí esto (${essay}), y me gustó. ¿Vieron ${k6}? Uso ${k6}.`,
        `${essay} y ${essay}`,
      ]) {
        expect(problems(text)).toEqual([]);
      }
    });

    it('rejects a link the conversation does not have, also one written differently', () => {
      expect(problems('Leí https://otro.com/x ayer.')).toEqual([`${LINK}https://otro.com/x`]);
      for (const link of ['https://k6.io', 'http://k6.io/', 'https://k6.io/docs']) {
        expect(problems(`Uso ${link} hace rato.`)).toEqual([`${LINK}${link}`]);
      }
    });

    it('rejects any link when the conversation has none, as in a title', () => {
      expect(problems(`Leí ${essay}`, { links: [] })).toEqual([`${LINK}${essay}`]);
      expect(problems(`Leí ${essay}`, { links: undefined })).toEqual([`${LINK}${essay}`]);
    });

    // The forum ends a link at a ), ], ', " or <, or before a final punctuation mark
    // (src/lib/markdown.tsx): it would be published broken.
    it('rejects a shared link the forum would cut', () => {
      const wiki = 'https://es.wikipedia.org/wiki/Clausura(informática)';
      expect(problems(`Leí ${wiki}.`, { links: [wiki] })).toEqual([
        `tiene un link de su conversación que el foro publicaría cortado: ${wiki.slice(0, -1)}`,
      ]);
    });

    it.each([
      'Está en HTTPS://GITHUB.COM/org/repo.',
      'Está en ftp://ejemplo.com/x.',
      'Cloná git+ssh://git@github.com/org/repo.git.',
      'Está en file:///etc/hosts.',
      'Está en www.ejemplo.com, gratis.',
      'Mirá:WWW.ejemplo.com',
      'Visité Awww.ejemplo.com hoy.',
      // Not an address, and rejected all the same: see the top of text-rules.ts.
      'Pasé de http:// a https:// y listo.',
    ])('rejects an address the forum does not link: %j', (text) => {
      expect(problems(text)).toEqual([ADDRESS]);
    });

    // Left out on purpose: see the top of text-rules.ts.
    it('takes an address with neither "://" nor "www." as plain text', () => {
      expect(problems('Está en github.com/org/repo y en ejemplo.com.')).toEqual([]);
    });
  });

  describe('members', () => {
    it('finds a member by full name or alias, whatever the case and the accents', () => {
      expect(problems('como decia LEONEL PEREZ')).toEqual([
        'nombra a Leonel Pérez',
        // "PEREZ" alone is a word of his name too.
        'nombra a Franco Perez',
      ]);
      expect(problems('lo de garcia martoni me sirvió.')).toEqual([
        'nombra a Facundo García Martoni',
      ]);
      expect(problems('lo de iñaki garcía me sirvió.')).toEqual(['nombra a Iñaki García']);
    });

    it('finds a name whatever is between its words, but a letter', () => {
      for (const text of ['leonel\npérez', 'leonel  pérez', 'leonel-pérez', 'leonel/pérez']) {
        expect(problems(`como decía ${text}.`)).toEqual(['nombra a Leonel Pérez']);
      }
      expect(problems('como decía leonel y pérez.')).toEqual([]);
    });

    it('finds the first name of any member at a word that starts with a capital', () => {
      expect(problems('Leonel me recomendó el plan.')).toEqual(['nombra a Leonel Pérez']);
      expect(problems('Lo charlé con AGUSTIN y con Agustin.')).toEqual([
        'nombra a Agustín Sánchez',
      ]);
      expect(problems('Para ser Franco, no me convenció.')).toEqual(['nombra a Franco Perez']);
      expect(problems('LEonel me ayudó.')).toEqual(['nombra a Leonel Pérez']);
      expect(problems('@Iñaki me lo pasó.')).toEqual(['nombra a Iñaki García']);
      expect(problems('Facundo me lo pasó.')).toEqual([
        'nombra a Facundo Padilla',
        'nombra a Facundo García Martoni',
      ]);
    });

    // Strict on purpose: see the top of text-rules.ts.
    it('finds a name at the start of a longer word, so that no cut can show it', () => {
      expect(problems('Usé Leonelito ayer.')).toEqual(['nombra a Leonel Pérez']);
      expect(problems('Agustinito me lo pasó.')).toEqual(['nombra a Agustín Sánchez']);
      expect(problems('como decía leonel pérezoso.')).toEqual(['nombra a Leonel Pérez']);
      expect(problems('Usé aLeonel ayer.')).toEqual([]);
    });

    it('finds a surname alone, or a middle name, at a word that starts with a capital', () => {
      const everyone = [{ name: 'Facundo Padilla' }, { name: 'Iñaki Fernando Lozano' }];
      const named = (text: string) => problems(text, { members: everyone });
      expect(named('Como dijo Padilla, conviene medir.')).toEqual(['nombra a Facundo Padilla']);
      expect(named('Lo charlé con LOZANO ayer.')).toEqual(['nombra a Iñaki Fernando Lozano']);
      expect(named('Fernando me lo pasó.')).toEqual(['nombra a Iñaki Fernando Lozano']);
      expect(named('Ahora uso padilla y lozano.')).toEqual([]);
    });

    it('leaves out a word of a name with fewer than three letters', () => {
      const everyone = [{ name: 'Santiago De Marco' }];
      expect(problems('De a poco lo fui armando.', { members: everyone })).toEqual([]);
      expect(problems('Lo armó De Marco.', { members: everyone })).toEqual([
        'nombra a Santiago De Marco',
      ]);
    });

    it('takes the examples of the contract as it says', () => {
      const everyone = [{ name: 'Leo Apaza' }, { name: 'Arturo Grande' }];
      const named = (text: string) => problems(text, { members: everyone });
      expect(named('Me pasa que leo poco y eso es un problema grande.')).toEqual([]);
      expect(named('Leo poco.')).toEqual(['nombra a Leo Apaza']);
      expect(named('Grande el aporte.')).toEqual(['nombra a Arturo Grande']);
    });

    it('takes a first name that starts in lowercase as a word', () => {
      expect(problems('Para ser franco, no me convenció.')).toEqual([]);
    });

    it('finds the author too: the function is not told who that is', () => {
      expect(problems('Soy Facundo Padilla y vengo probando Bun.')).toContain(
        'nombra a Facundo Padilla',
      );
    });

    it('finds a name across two paragraphs, which the description joins', () => {
      expect(problems('Lo armé con leonel\n\npérez fue otro tema.')).toEqual([
        'nombra a Leonel Pérez',
      ]);
    });

    it('finds a name that starts in a link of the conversation and goes on after it', () => {
      const profile = 'https://github.com/leonel';
      expect(
        problems(`Mi perfil: ${profile} pérez y ahí está todo.`, { links: [profile] }),
      ).toEqual(['nombra a Leonel Pérez']);
      expect(problems(`Mi perfil: ${profile} y ahí está todo.`, { links: [profile] })).toEqual([]);
    });

    it('takes no name from a link of the conversation, and takes it from any other link or address', () => {
      const repo = 'https://github.com/Leonel/tool';
      expect(problems(`Mi repo: ${repo}`, { links: [repo] })).toEqual([]);
      expect(problems('Está en github.com/Leonel/tool.')).toEqual(['nombra a Leonel Pérez']);
      expect(problems('Leí https://otro.com/Leonel ayer.')).toEqual([
        `${LINK}https://otro.com/Leonel`,
        'nombra a Leonel Pérez',
      ]);
    });

    it('reports every problem of a text the forum shows as written', () => {
      expect(problems('Leonel pasó https://otro.com/x y www.ejemplo.com')).toEqual([
        `${LINK}https://otro.com/x`,
        ADDRESS,
        'nombra a Leonel Pérez',
      ]);
    });

    it('goes by members.ts when it is given no members', () => {
      expect(textProblems({ text: 'Como decía Leonel Pérez.' })).toContain('nombra a Leonel Pérez');
    });
  });
});
