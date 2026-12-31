const SEPARATOR_ONLY_LINE_PATTERN = /^[\s\-=_*~─━═]{3,}$/;
const DECORATIVE_BULLET_PREFIX_PATTERN = /^(?:[•●◦▪▸►‣⁃–—→⇒✓✔☑]|\*|\+|-)[ \t]+/;
const BARE_BULLET_LINE_PATTERN = /^(?:[•●◦▪▸►‣⁃–—→⇒✓✔☑]|\*|\+|-)$/;

/**
 * Deterministically normalizes messy pasted workout split text into a compact,
 * readable format without altering exercise names, sets/reps, weights, RPE/RIR,
 * rest periods, numbered lists, superset labels, or inline slashes/dashes.
 *
 * Pure, synchronous, idempotent, zero network calls, zero AI tokens.
 */
export function normalizePastedRoutine(raw: string): string {
  // 1. Convert Windows/Mac line endings to standard LF
  const lf = raw.replace(/\r\n?/g, "\n");

  // 2. Replace non-breaking spaces with regular spaces; strip zero-width/BOM chars
  const cleanedChars = lf.replace(/\u00A0/g, " ").replace(/[\u200B\uFEFF]/g, "");

  // 3. Line-by-line normalization
  const normalizedLines: string[] = [];
  for (const rawLine of cleanedChars.split("\n")) {
    let line = rawLine.replace(/^[ \t]+|[ \t]+$/g, "");

    if (line.length === 0) {
      normalizedLines.push("");
      continue;
    }

    if (
      SEPARATOR_ONLY_LINE_PATTERN.test(line) ||
      BARE_BULLET_LINE_PATTERN.test(line)
    ) {
      continue;
    }

    if (DECORATIVE_BULLET_PREFIX_PATTERN.test(line)) {
      line = line.replace(DECORATIVE_BULLET_PREFIX_PATTERN, "- ");
    }

    // Collapse repeated internal horizontal whitespace to a single space
    line = line.replace(/[ \t]+/g, " ").replace(/^[ \t]+|[ \t]+$/g, "");

    if (line.length > 0) {
      normalizedLines.push(line);
    }
  }

  // 4. Collapse 2+ consecutive blank lines into at most one blank line
  const collapsed = normalizedLines.join("\n").replace(/\n{3,}/g, "\n\n");

  // 5. Trim outer whitespace / blank lines
  return collapsed.trim();
}
