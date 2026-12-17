// What the title and the text of an extracted forum thread have to be: plain prose the forum shows
// as it is written, that names no member and links only to what its conversation shared. One
// function, used by temas.test.ts over temas.json and tested in text-rules.test.ts.
//
// The site shows a thread in two ways, and it has to read the same in both:
//   - through its Markdown, on the page of the thread (linksIfAsWritten). A title is shown as
//     plain text (cut to fit, or as a slug in the browser tab), and is held to the same rules;
//   - through plainText, in its description (the one a shared link carries), which joins the
//     paragraphs into one line and changes the text in more ways: it drops ` * _ > and #, keeps
//     only the text of a [text](target) and drops a ``` block. A text it would change in any of
//     those ways is rejected, so the description is always the page's text in one line.
// "As it is written" is about the words, the marks and the links, not the blank space: a page shows
// any run of spaces as one, so text that needs its indentation is not for a thread.
//
// The rules are strict on purpose, so that none of them has to guess. Whoever writes the thread
// rewords what one of them rejects by mistake:
//   - Only ordinary prose characters, with every accent written as one character (NFC).
//   - No Markdown at all, so a thread with code, a list or a link with its own text is reworded.
//   - No ` * _ > or #, also where they mean nothing ("C#", "node_modules", "a > b") or are part of
//     a shared link ("#fragment", "a_b"): the description would drop them.
//   - A name is found at the start of a word, so a word that starts with one is rejected too:
//     "Leonelito", "Federal" or "Máximo" at the start of a sentence, "Santiago" the city. A place
//     that cuts the text to fit ("Leonel…") never shows a name the whole text didn't have.
//   - Any word of three letters or more of a member's name counts on its own, first name or
//     surname, also of a member who was not in the conversation: summaries name people by one of
//     them alone. It counts when its first letter is a capital, whatever the case of the rest
//     ("Leonel", "PÉREZ", "LEonel"), so "Grande" or "Torres" opening a sentence is rejected too.
//   - "://" and "www." are rejected wherever they are, also when they are not an address ("pasé
//     de http:// a https://", "Awww.").
// And three things are left out: an address written with neither of them ("github.com/org/repo")
// is plain text, for the forum and here, since nothing tells it apart from "Next.js/React"; a word
// of a name that starts in lowercase is a word ("franco", "leo", "grande"), not a name, and a name
// in lowercase is found only whole; and a name entirely inside a link of the conversation names no
// one. A cut to fit may show part of a shared link: it is still that link, not another one.

import { members as allMembers, type Member } from '@/data/whatsapp-conversations/members';
import { plainText } from '@/lib/markdown';
import { linksIfAsWritten } from '@/lib/markdown-blocks';

// Ordinary prose: ASCII, the signs Spanish prose uses, and a Latin letter with its accents in one
// character. Out: emojis, invisible characters, other alphabets, tabs, a loose accent mark, and
// look-alikes that normalization turns into something else (the Kelvin sign, the Greek ";").
const PROSE_SIGNS = /^[\n\x20-\x7E¡¿«»°–—‘’“”…€→]$/u;
const ACCENTED_LETTER = /^[A-Za-z][\u0300-\u036F]+$/u;
const isProse = (character: string) =>
  PROSE_SIGNS.test(character) ||
  (character.normalize('NFC') === character && ACCENTED_LETTER.test(character.normalize('NFD')));

// The two ways to write an address without marks. The forum links only the first, with http(s).
const ADDRESS = /:\/\/|www\./i;

const stripAccents = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036F]/g, '');

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The words of a name at the start of a word, whatever the case, with no letter between one and
// the next: neither a line break nor a hyphen hides it. Over a text without accents every letter
// is ASCII.
const startOfWords = (name: string) => {
  const words = stripAccents(name).trim().split(/\s+/).map(escapeRegExp).join('[^A-Za-z]+');
  return new RegExp(`(?<![A-Za-z])${words}`, 'gi');
};

// The words of a name that count on their own: see the top of this file.
const wordsOfName = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .filter((word) => stripAccents(word).length >= 3);

const codePoint = (character: string) =>
  `U+${(character.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`;

export interface CheckedText {
  /** The title or the text of the thread. */
  text: string;
  /** The links of its conversation. None for a title: it carries no links. */
  links?: string[];
  /** Every known member: members.ts unless a test passes its own. */
  members?: Member[];
}

/**
 * What is wrong with the title or the text of a thread, one line per problem:
 * 1. A character that is not ordinary prose. Nothing else is checked until there is none.
 * 2. Blank space at the start or the end, anything the page would not show as it is written
 *    (linksIfAsWritten), or that the description would change. Nothing else is checked until
 *    there is nothing.
 * 3. A link that is not one of its conversation's, character by character (one the forum would cut
 *    short is reported apart), and any other address with "://" or "www.".
 * 4. A member, the author included, also across two paragraphs (the description joins them): by
 *    full name or alias at the start of a word, whatever the case and the accents, and by a word of
 *    their name at the start of a word that begins with a capital. A name entirely inside a link of
 *    the conversation names no one; one that starts in a link and goes on after it does.
 */
export const textProblems = ({ text, links = [], members = allMembers }: CheckedText): string[] => {
  const strange = [...new Set([...text].filter((character) => !isProse(character)))];
  if (strange.length > 0) {
    return [`tiene caracteres fuera de los permitidos: ${strange.map(codePoint).join(', ')}`];
  }

  // The form of the forum trims them; the migration would keep them.
  if (text !== text.trim()) return ['tiene espacios o saltos de línea al principio o al final'];

  const shown = linksIfAsWritten(text);
  if (!shown) return ['tiene Markdown: el foro no lo mostraría tal como está escrito'];
  const pageLinks = [...new Set(shown)];
  // The description is plainText of the text: it may only join its lines.
  if (plainText(text) !== text.replace(/\s+/g, ' ').trim()) {
    return ['tiene ` * _ > # o [texto](destino): la descripción del tema lo mostraría cambiado'];
  }

  // The whole text, which shows on the page as it is written and in the description in one line,
  // without accents; and where each of its links is in it.
  const reading = stripAccents(text);
  const spansOf = (link: string) => {
    const plain = stripAccents(link);
    const spans: [number, number][] = [];
    for (let at = reading.indexOf(plain); at >= 0; at = reading.indexOf(plain, at + 1)) {
      spans.push([at, at + plain.length]);
    }
    return spans;
  };
  const linkSpans = pageLinks.flatMap(spansOf);
  // Only a link of the conversation names no one: another one is rejected, and its name is too.
  const sharedSpans = pageLinks.filter((link) => links.includes(link)).flatMap(spansOf);
  const inALink = (start: number, end: number) =>
    sharedSpans.some(([from, to]) => start >= from && end <= to);
  const found = (pattern: RegExp, fromACapital = false) =>
    [...reading.matchAll(pattern)].some(
      ({ 0: match, index }) =>
        !inALink(index, index + match.length) && (!fromACapital || /^[A-Z]/.test(match)),
    );
  const withoutLinks = linkSpans.reduce(
    (rest, [from, to]) => rest.slice(0, from) + ' '.repeat(to - from) + rest.slice(to),
    reading,
  );

  const byName = members
    .filter(({ name, aliases = [] }) =>
      [name, ...aliases].some((alias) => found(startOfWords(alias))),
    )
    .map(({ name }) => name);
  const byWord = members
    .filter(({ name }) => wordsOfName(name).some((word) => found(startOfWords(word), true)))
    .map(({ name }) => name);

  // A link of the conversation, written whole, that the forum ends early (at a ), ], ', " or <,
  // or before a final punctuation mark): it is published as another one.
  const cut = (link: string) =>
    links.some((shared) => shared !== link && shared.startsWith(link) && text.includes(shared));
  return [
    ...pageLinks
      .filter((link) => !links.includes(link))
      .map((link) =>
        cut(link)
          ? `tiene un link de su conversación que el foro publicaría cortado: ${link}`
          : `tiene un link que no está entre los de su conversación: ${link}`,
      ),
    ...(ADDRESS.test(withoutLinks)
      ? ['tiene una dirección con "://" o "www." que el foro no publica como link']
      : []),
    ...[...new Set([...byName, ...byWord])].map((name) => `nombra a ${name}`),
  ];
};
