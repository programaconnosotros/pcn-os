import { isThirdPerson, isThirdPersonTema } from './third-person';

// The voice rule of the forum threads. The comment above isThirdPersonTema in third-person.ts is
// its contract: what it rejects, its two exceptions and what follows from them.

describe('isThirdPersonTema', () => {
  it.each([
    'En su caso alcanzó con el plan gratuito.',
    'Le funcionó bajar el contexto.',
    'A la semana le pasó lo mismo.',
    'Se pasó a Neovim hace un año.',
    'Armó el pipeline en una tarde.',
    'Primero probó con Docker.',
    'Llegó a la misma conclusión.',
    'Pasó de React a Svelte.',
    'El plan cubre su uso diario.',
    'Le funcionó',
    'LE FUNCIONÓ.',
  ])('rejects a text about its author in third person: %s', (text) => {
    expect(isThirdPersonTema(text)).toBe(true);
  });

  it.each([
    'Me pasó de todo migrando a Prisma 7.',
    'Con ese deploy nos pasó de todo.',
    'Se me pasó de largo ese cambio.',
    'Me llegó un mail y se me armó un lío.',
    'Nos  llegó la factura y era el doble.',
    'Vengo probando Bun y me funcionó: yo uso el plan de 100 USD.',
    'Usá el modo plan, medí antes de optimizar y no confundas los límites.',
    'Pasé de React a Svelte, armé el pipeline, probé con Docker y llegué a lo mismo.',
    'Me desarmó el esquema y comprobó que fallaba.',
  ])('accepts a text in first person or addressed to the reader: %s', (text) => {
    expect(isThirdPersonTema(text)).toBe(false);
  });

  it('reads a phrase across any blank space between its words', () => {
    for (const text of [
      'Le  funcionó.',
      'Le\nfuncionó.',
      'En su\ncaso alcanzó.',
      'Pasó\nde React.',
    ]) {
      expect(isThirdPersonTema(text)).toBe(true);
    }
    expect(isThirdPersonTema('Ayer me\nllegó un mail.')).toBe(false);
  });

  it('finds "en su caso" anywhere, and the other phrases only within a sentence', () => {
    expect(isThirdPersonTema('En su\n\ncaso alcanzó.')).toBe(true);
    expect(isThirdPersonTema('Le\n\nfuncionó.')).toBe(false);
  });

  it('reads an accent the same as one character or as a combining mark', () => {
    expect(isThirdPersonTema('¿Quie\u0301n probó Bun?')).toBe(false);
    expect(isThirdPersonTema('Probo\u0301 Bun.')).toBe(true);
    expect(isThirdPersonTema('Fue Ana quien probo\u0301 Docker.')).toBe(true);
  });

  describe('with an indefinite subject', () => {
    it.each([
      '¿A alguien le pasó lo mismo?',
      '¿Alguien probó Bun en producción?',
      '¿A alguien más le pasó lo mismo?',
      '¿Alguien de acá armó algo parecido?',
      '¿A alguien se le armó un lío?',
      '¿Alguien se pasó a Neovim?',
      '¿A alguno el plan le cubre su uso diario?',
      'A nadie le sirvió ese curso.',
      '¿Alguna pasó de React a Svelte?',
      '¿Algunos llegó a usarlo? ¿Algunas de ustedes probó la beta?',
      'Quiero saber a quién le resultó y quiénes probó la beta.',
      '¿ALGUIEN PROBÓ BUN?',
      '¿Alguien con Opus 5.5 probó esto en next.config?',
    ])('accepts a verb that comes after it in the sentence: %s', (text) => {
      expect(isThirdPersonTema(text)).toBe(false);
    });

    it.each([
      // "quien" without its accent is a relative: there is someone concrete behind it.
      'Fue Ana quien probó Docker.',
      // The verb comes before the indefinite word.
      'Probó Bun y alguien preguntó cómo.',
      // The indefinite word is in another sentence.
      '¿Alguien usa Bun? Le funcionó desde el primer día.',
      'Le funcionó desde el primer día. ¿Alguien más usa Bun?',
      '¿Alguien usa Bun?! Probó de todo.',
      'Alguien preguntó por Bun… Probó de todo.',
      'Busco a alguien... Probó Bun.',
      '¿Alguien usa Bun\n\nLe funcionó',
      // "en su caso" is never excepted.
      '¿A alguien en su caso le sirvió?',
    ])('still rejects: %j', (text) => {
      expect(isThirdPersonTema(text)).toBe(true);
    });

    it('takes a single line break as part of the sentence', () => {
      expect(isThirdPersonTema('¿Alguien de acá\nprobó Bun?')).toBe(false);
    });

    it('ends the sentence also after closing quotes or brackets', () => {
      for (const closing of ['"', "'", '’', '”', '»', ')', ']', ')»']) {
        expect(isThirdPersonTema(`(¿Alguien usa Bun?${closing} Le funcionó.`)).toBe(true);
      }
      expect(isThirdPersonTema('¿Alguien usa Bun?“ Le funcionó.')).toBe(false);
    });

    it('excepts nothing in another text checked on its own', () => {
      const title = 'Busco a alguien que haya migrado a Bun';
      const content = 'Probó Bun y le funcionó desde el primer día.';
      expect(isThirdPersonTema(title)).toBe(false);
      expect(isThirdPersonTema(content)).toBe(true);
      expect(isThirdPersonTema(`${title}\n${content}`)).toBe(false);
    });
  });

  describe('words of the exceptions in an identifier', () => {
    it('take no exception from it', () => {
      for (const text of [
        'El módulo alguien2 falló y le funcionó con Docker.',
        'Nadiecito probó la beta.',
        'El script de_alguien falló y le funcionó con Docker.',
        'El paquete alguien-js falló y le funcionó con Docker.',
        'El archivo alguien.ts falló y le funcionó con Docker.',
        'Desde repo_me llegó a la misma conclusión.',
        'Desde about.me llegó un mail.',
        'Desde repo-me llegó tarde.',
        'Con 2nos llegó a la misma conclusión.',
      ]) {
        expect(isThirdPersonTema(text)).toBe(true);
      }
    });

    it('keep the exception next to punctuation or a slash', () => {
      for (const text of [
        '¿Alguien/alguna probó Bun?',
        'Busco a alguien, probó Bun y me sirve.',
        'Ojo -alguien probó Bun- con esto.',
      ]) {
        expect(isThirdPersonTema(text)).toBe(false);
      }
    });
  });

  // Known and accepted: see "What follows from that" in third-person.ts.
  describe('documented cases', () => {
    it.each([
      'En el laburo se armó un debate sobre esto.',
      'Mi equipo probó Bun y volvimos a Node.',
      'El build pasó de 4 minutos a 40 segundos.',
    ])(
      'rejects first-person narrative that uses a listed verb with another subject: %s',
      (text) => {
        expect(isThirdPersonTema(text)).toBe(true);
      },
    );

    it.each(['Usa Neovim hace un año.', 'Eligió el plan de 100 USD y lo migró en una tarde.'])(
      'accepts third person told with a verb that is not listed: %s',
      (text) => {
        expect(isThirdPersonTema(text)).toBe(false);
      },
    );

    it('accepts the rest of a sentence after an indefinite word', () => {
      expect(isThirdPersonTema('Alguien le avisó y al final le funcionó bajar el contexto.')).toBe(
        false,
      );
    });
  });

  it('reads a long run of end marks quickly', () => {
    const start = Date.now();
    expect(isThirdPersonTema(`a${'.'.repeat(100_000)}b`)).toBe(false);
    expect(Date.now() - start).toBeLessThan(1_000);
  });
});

describe('isThirdPerson, the rule of the consejos', () => {
  it('takes neither exception of the forum threads', () => {
    for (const text of ['Me llegó un mail.', '¿Alguien probó Bun?', 'A nadie le sirvió.']) {
      expect(isThirdPerson(text)).toBe(true);
      expect(isThirdPersonTema(text)).toBe(false);
    }
  });
});
