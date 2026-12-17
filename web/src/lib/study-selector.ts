export interface StudySelectorOption {
  id: string;
  title: string;
  creator_name: string;
  publication_year: number;
}

/**
 * Formats a creator-video option into a concise single-line display string for
 * combobox input display when a record is selected.
 */
export function formatStudyOptionLabel(option: StudySelectorOption): string {
  return `${option.title} (${option.creator_name} · ${option.publication_year})`;
}

/**
 * Filters creator-video options using case-insensitive multi-token substring matching
 * across title, creator_name, and publication_year. Every whitespace-separated token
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
    const creatorName = option.creator_name.toLowerCase();
    const year = String(option.publication_year);

    return tokens.every(
      (token) =>
        title.includes(token) || creatorName.includes(token) || year.includes(token)
    );
  });
}

/**
 * Merges extra study options (e.g. a guideline's existing anchor studies) into
 * the preloaded list without duplicating IDs, ensuring selected studies outside
 * the top-N preloaded list remain resolvable and visible.
 */
export function mergeStudySelectorOptions(
  baseOptions: readonly StudySelectorOption[],
  extraOptions: readonly StudySelectorOption[]
): StudySelectorOption[] {
  if (extraOptions.length === 0) {
    return [...baseOptions];
  }

  const seen = new Set(baseOptions.map((opt) => opt.id));
  const missing: StudySelectorOption[] = [];
  for (const opt of extraOptions) {
    if (!seen.has(opt.id)) {
      seen.add(opt.id);
      missing.push(opt);
    }
  }

  return missing.length === 0 ? [...baseOptions] : [...missing, ...baseOptions];
}
