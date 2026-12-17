// Turns what someone types or pastes into the "Stack tecnológico" field into separate tags.
// With a separator (comma, semicolon, pipe, newline, tab) spaces stay inside each item;
// without one, the text splits on whitespace.

const SEPARATORS = /[,;|\n\r\t]/;
const LEADING_MARKER = /^[#•*-]\s*/;

export function parseTechList(text: string): string[] {
  const parts = SEPARATORS.test(text) ? text.split(/[,;|\n\r\t]+/) : text.split(/\s+/);

  const seen = new Set<string>();
  const tags: string[] = [];
  for (const part of parts) {
    const tag = part.trim().replace(LEADING_MARKER, '').trim();
    const key = tag.toLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
  }
  return tags;
}

/**
 * Adds `incoming` to `current`, skipping tags already there (case-insensitive).
 * Length is not checked here: the form's schema validation reports tags that are too long.
 */
export function mergeTechTags(current: string[], incoming: string[]): string[] {
  const seen = new Set(current.map((t) => t.toLowerCase()));
  const merged = [...current];
  for (const tag of incoming) {
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(tag);
  }
  return merged;
}
