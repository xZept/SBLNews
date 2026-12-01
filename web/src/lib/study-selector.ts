export interface StudySelectorOption {
  id: string;
  title: string;
  journal: string;
  publication_year: number;
}

/**
 * Formats a study option into a concise single-line display string for
 * combobox input display when a study is selected.
 */
export function formatStudyOptionLabel(option: StudySelectorOption): string {
  return `${option.title} (${option.journal} · ${option.publication_year})`;
}

/**
 * Filters study options using case-insensitive multi-token substring matching
 * across title, journal, and publication_year. Every whitespace-separated token
 * in `query` must match at least one of those fields.
 */
export function filterStudyOptions<T extends StudySelectorOption>(
  options: readonly T[],
  query: string
): T[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) {
    return [...options];
  }

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return [...options];
  }

  return options.filter((option) => {
    const title = option.title.toLowerCase();
    const journal = option.journal.toLowerCase();
    const year = String(option.publication_year);

    return tokens.every(
      (token) =>
        title.includes(token) || journal.includes(token) || year.includes(token)
    );
  });
}
