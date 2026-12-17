// Texts extracted from the conversations are shown as published by the member, so they speak in
// first person (or address the reader). Phrases that talk about the author in third person read
// as someone else's quote.
// Whole words: `\b` doesn't treat accented letters as part of a word.
const words = (pattern: string) => new RegExp(`(?<!\\p{L})(${pattern})(?!\\p{L})`, 'iu');

const THIRD_PERSON = [
  words('en su caso'),
  words('le (funcionó|resultó|permitió|sirvió|pasó|bloquearon|dio)'),
  words('se pasó|armó|probó|llegó|pasó de|cubre su'),
];

/** Whether the text talks about its author in third person ("le funcionó", "en su caso"). */
export const isThirdPerson = (text: string) => THIRD_PERSON.some((pattern) => pattern.test(text));

// isThirdPersonTema is the same rule for a forum thread, which reads differently: it is
// first-person narrative ("me pasó de todo") and often opens with a question to the group
// ("¿alguien probó Bun?"). It is an approximation too, a short list of phrases and not a reading
// of the sentence. What it does, exactly:
//
// It reads plain prose: text-rules.ts lets nothing else into a thread. An accent counts the same
// written as one character or as a letter and a combining mark.
//
// It rejects a text that has, with no letter right before or after, whatever the case and with
// any blank space between the words of a phrase (a single line break too; a blank line ends the
// sentence, so only (a) is found across one):
//   a. "en su caso", anywhere in the text;
//   b. "le" followed by funcionó, resultó, permitió, sirvió, pasó, bloquearon or dio;
//   c. "se pasó";
//   d. armó, probó, llegó or "pasó de";
//   e. "cubre su".
//
// With two exceptions, read one sentence at a time:
//   1. To the author: (d) right after "me" or "nos", with only blank space in between and in the
//      same sentence, is not rejected ("me pasó de todo", "nos llegó el aviso", "se me armó un
//      lío"). The verb is in third person, but it tells what happened to whoever is speaking.
//   2. Indefinite subject: (b) to (e) are not rejected when alguien, nadie, alguno, alguna,
//      algunos, algunas, quién or quiénes comes earlier in the same sentence ("¿a alguien más le
//      pasó lo mismo?", "¿alguien de acá probó Bun?"). "quién" and "quiénes" count only with their
//      accent: "quien" is a relative with someone concrete behind it ("fue Ana quien probó
//      Docker"). (a) is never excepted.
// The words of both exceptions don't count as part of an identifier: next to a "_", or joined to
// a letter or a digit directly or by one "." or "-" ("alguien2", "alguien_js", "about.me").
// A sentence ends at ".", "!", "?" or "…", followed by blank space or the end of the text, also
// with closing quotes or brackets in between (" ' ’ ” » ) ]), and at a blank line.
//
// What follows from that, and is known:
//   - It rejects first-person narrative that uses those verbs with another subject ("se armó un
//     debate", "mi equipo probó Bun", "el build pasó de 4 minutos a 40 segundos").
//   - It accepts third person told with any other verb ("usa", "eligió", "lo migró").
//   - After an indefinite word it accepts the rest of the sentence, whoever the verb is about
//     ("alguien le avisó y al final le funcionó").
// Whoever writes the thread rewords what is rejected by mistake.

const phrase = (pattern: string) =>
  new RegExp(`(?<!\\p{L})(?:${pattern.replaceAll(' ', '\\s+')})(?!\\p{L})`, 'iu');

// The edges of a word of the exceptions: nothing that joins it to an identifier.
const START = '(?<![\\p{L}\\p{N}_])(?<![\\p{L}\\p{N}][.-])';
const END = '(?![\\p{L}\\p{N}_])(?![.-][\\p{L}\\p{N}])';

const ALWAYS = phrase('en su caso');

const VERBS = phrase(
  [
    'le (?:funcionó|resultó|permitió|sirvió|pasó|bloquearon|dio)',
    'se pasó',
    `(?<!${START}(?:me|nos)\\s+)(?:armó|probó|llegó|pasó de)`,
    'cubre su',
  ].join('|'),
);

const INDEFINITE = new RegExp(
  `${START}(?:alguien|nadie|alguno|alguna|algunos|algunas|quién|quiénes)${END}`,
  'iu',
);

// A run of end marks is matched from its first one only, so a long run is read once. A decimal
// ("Opus 5.5") or a file name ("next.config") is not the end of a sentence.
const SENTENCE_END = /(?<![.!?…])[.!?…]+["'’”»)\]]*(?=\s|$)|\n\s*\n/u;

/**
 * Whether a forum thread talks about its author in third person. An approximation: the comment
 * above says exactly what it covers.
 */
export const isThirdPersonTema = (text: string) => {
  const normalized = text.normalize('NFC');
  if (ALWAYS.test(normalized)) return true;
  return normalized.split(SENTENCE_END).some((sentence) => {
    const indefinite = INDEFINITE.exec(sentence);
    return VERBS.test(indefinite ? sentence.slice(0, indefinite.index) : sentence);
  });
};
