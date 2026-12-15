// Lowercase without accents, one UTF-16 unit at a time so indices line up with the original text.
export const normalize = (text: string) =>
  text
    .split('')
    .map((char) => char.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().charAt(0) || char)
    .join('');

/** The [start, end) spans of `text` that match any word of `query`, merged and in order. */
export function matchRanges(text: string, query: string): [number, number][] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length || !text) return [];
  const haystack = normalize(text);
  const ranges: [number, number][] = [];
  for (const word of words) {
    for (let at = haystack.indexOf(word); at !== -1; at = haystack.indexOf(word, at + word.length))
      ranges.push([at, at + word.length]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const [start, end] of ranges) {
    const last = merged.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}
