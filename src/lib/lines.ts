/** Bullets, tick boxes and numbering at the start of a line: "- ", "• ", "[ ] ", "3. ". */
const MARKER = /^(?:[-*•·–—▪◦‣☐☑✓✔]\s*(?=\S)(?:\[[ xX]?\]\s*)?|\[[ xX]?\]\s*|\d{1,3}[.)]\s+)/;

/**
 * Splits typed or pasted text into list items, one per line.
 * Bullets and numbering are only taken off when there are several lines, so a single item is kept as typed.
 */
export function listLines(text: string): string[] {
  const lines = text
    .split(/[\r\n\u2028\u2029]+/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return lines;
  return lines.map((l) => l.replace(MARKER, '').trim()).filter(Boolean);
}
