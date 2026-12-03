// The words a character says in a line of the chapter.
//
// The narration around them is left to the picture: only the words inside the
// quotation marks are spoken and only they are painted into the frame.

/**
 * The speech in a line: what is said, and whether the line carries narration
 * around the words (a line that is only speech is not a quotation).
 */
export function paintedWords(line) {
  if (!line) return null;
  const spans = line.text.match(/[“"]([^”"]+)[”"]/g);
  if (!spans) return null;
  const parts = spans.map((s) => s.replace(/^[“"]|[”"]$/g, '').trim()).filter(Boolean);
  if (!parts.length) return null;
  const narration = line.text.replace(/[“"][^”"]+[”"]/g, '').replace(/[“"]/g, '').trim();
  return { text: parts.join(' '), quoted: narration.length > 0 };
}

/**
 * The narration of a line: what is said around the words, without them.
 *
 * A line that carries only narration is all of itself; a line that carries
 * words as well is what is left once the words are taken out.
 */
export function narrationOf(line) {
  if (!line) return '';
  return line.text.replace(/[“"][^”"]+[”"]/g, '').replace(/[“"]/g, '').trim();
}
