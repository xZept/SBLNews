export interface CreatorDetectionRecord {
  channelId: string;
  displayName: string;
  handle?: string | null;
  creatorSlug?: string | null;
}

export interface CreatorDetectionResult {
  channelId: string | null;
  displayName: string | null;
  matchedAlias: string | null;
  matchCount: number;
  source: "explicit" | "auto" | "none";
}

const MIN_ALIAS_LENGTH = 3;

const STOPWORD_TOKENS = new Set<string>([
  "a",
  "an",
  "and",
  "are",
  "best",
  "big",
  "body",
  "build",
  "building",
  "chest",
  "coach",
  "core",
  "day",
  "days",
  "do",
  "doc",
  "does",
  "dr",
  "evidence",
  "exercise",
  "exercises",
  "fat",
  "fit",
  "fitness",
  "for",
  "form",
  "from",
  "full",
  "gain",
  "gains",
  "get",
  "growth",
  "guide",
  "gym",
  "high",
  "how",
  "hypertrophy",
  "in",
  "intensity",
  "is",
  "it",
  "lab",
  "leg",
  "legs",
  "lift",
  "lifting",
  "low",
  "mass",
  "max",
  "min",
  "more",
  "muscle",
  "muscles",
  "natural",
  "new",
  "not",
  "nutrition",
  "of",
  "on",
  "one",
  "optimal",
  "or",
  "peak",
  "plan",
  "power",
  "pro",
  "program",
  "progressive",
  "protein",
  "rep",
  "reps",
  "research",
  "rest",
  "rom",
  "routine",
  "science",
  "set",
  "sets",
  "should",
  "sleep",
  "split",
  "strength",
  "studies",
  "study",
  "the",
  "this",
  "tips",
  "to",
  "train",
  "trained",
  "training",
  "upper",
  "volume",
  "vs",
  "week",
  "weekly",
  "what",
  "why",
  "with",
  "workout",
  "workouts",
  "you",
  "your",
]);

/**
 * Curated static nickname overrides keyed by normalized creator slug,
 * display name fragment, or handle fragment.
 */
const STATIC_NICKNAME_OVERRIDES: readonly {
  matchKeys: readonly string[];
  aliases: readonly string[];
}[] = [
  {
    matchKeys: [
      "hypertrophy-academy",
      "hypertrophy academy",
      "dxklan",
      "hypertrophyacademy",
    ],
    aliases: ["declan"],
  },
];

function normalizeText(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

function normalizeQueryText(rawQuery: string): string {
  return rawQuery
    .toLowerCase()
    .replace(/([a-z0-9])['’]s(?=$|[^a-z0-9])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesWholeAlias(normalizedQuery: string, alias: string): boolean {
  const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegExp(alias)}($|[^a-z0-9])`);
  return pattern.test(normalizedQuery);
}

function extractFirstToken(displayNameBase: string): string | null {
  const cleaned = normalizeText(
    displayNameBase.replace(/[^a-zA-Z0-9\s]/g, " ")
  );
  const first = cleaned.split(" ")[0] ?? "";
  if (first.length < MIN_ALIAS_LENGTH || STOPWORD_TOKENS.has(first)) {
    return null;
  }
  return first;
}

function extractBaseAndParentheticals(displayName: string): {
  base: string;
  parentheticals: string[];
} {
  const parentheticals: string[] = [];
  const base = displayName.replace(/\(([^)]+)\)/g, (_match, inner: string) => {
    const normalized = normalizeText(inner);
    if (normalized.length >= MIN_ALIAS_LENGTH) {
      parentheticals.push(normalized);
    }
    return " ";
  });

  return {
    base: normalizeText(base),
    parentheticals,
  };
}

function addAliasIfValid(target: Set<string>, raw: string | null | undefined): void {
  if (!raw) return;
  const normalized = normalizeText(raw);
  if (normalized.length < MIN_ALIAS_LENGTH) return;
  if (STOPWORD_TOKENS.has(normalized)) return;
  target.add(normalized);
}

function getOverrideAliases(creator: CreatorDetectionRecord): string[] {
  const normalizedSlug = normalizeText(creator.creatorSlug ?? "");
  const normalizedName = normalizeText(creator.displayName);
  const normalizedHandle = normalizeText(creator.handle ?? "").replace(/^@+/, "");

  const result: string[] = [];
  for (const override of STATIC_NICKNAME_OVERRIDES) {
    const matches = override.matchKeys.some(
      (key) =>
        normalizedSlug === key ||
        normalizedHandle === key ||
        normalizedName.includes(key)
    );
    if (matches) {
      for (const alias of override.aliases) {
        result.push(normalizeText(alias));
      }
    }
  }
  return result;
}

function buildAliasesByChannel(
  creators: readonly CreatorDetectionRecord[]
): Map<string, { record: CreatorDetectionRecord; aliases: string[] }> {
  // First pass: count unique first-name tokens across distinct channelIds.
  const firstTokenOwners = new Map<string, Set<string>>();
  const firstTokenPerCreator = new Map<string, string | null>();

  for (const creator of creators) {
    const channelId = creator.channelId.trim();
    if (!channelId) continue;
    const { base } = extractBaseAndParentheticals(creator.displayName);
    const firstToken = extractFirstToken(base);
    firstTokenPerCreator.set(channelId, firstToken);
    if (firstToken) {
      let owners = firstTokenOwners.get(firstToken);
      if (!owners) {
        owners = new Set<string>();
        firstTokenOwners.set(firstToken, owners);
      }
      owners.add(channelId);
    }
  }

  // Second pass: derive normalized aliases per distinct channelId.
  const byChannel = new Map<
    string,
    { record: CreatorDetectionRecord; aliases: string[] }
  >();

  for (const creator of creators) {
    const channelId = creator.channelId.trim();
    if (!channelId || byChannel.has(channelId)) continue;

    const aliasSet = new Set<string>();
    const { base, parentheticals } = extractBaseAndParentheticals(
      creator.displayName
    );

    addAliasIfValid(aliasSet, creator.displayName);
    addAliasIfValid(aliasSet, base);
    for (const part of parentheticals) {
      addAliasIfValid(aliasSet, part);
    }

    if (creator.handle) {
      const normalizedHandle = normalizeText(creator.handle);
      addAliasIfValid(aliasSet, normalizedHandle);
      addAliasIfValid(aliasSet, normalizedHandle.replace(/^@+/, ""));
    }

    if (creator.creatorSlug) {
      const normalizedSlug = normalizeText(creator.creatorSlug);
      addAliasIfValid(aliasSet, normalizedSlug.replace(/-/g, " "));
      addAliasIfValid(aliasSet, normalizedSlug);
    }

    const firstToken = firstTokenPerCreator.get(channelId);
    if (firstToken && firstTokenOwners.get(firstToken)?.size === 1) {
      aliasSet.add(firstToken);
    }

    for (const overrideAlias of getOverrideAliases(creator)) {
      addAliasIfValid(aliasSet, overrideAlias);
    }

    // Prefer longer, more specific aliases first for matchedAlias reporting.
    const sortedAliases = Array.from(aliasSet).sort(
      (a, b) => b.length - a.length
    );
    byChannel.set(channelId, { record: creator, aliases: sortedAliases });
  }

  return byChannel;
}

/**
 * Deterministically detects whether a natural-language query unambiguously
 * targets a single curated creator channel.
 */
export function detectSingleCreatorFromQuery(
  rawQuery: string,
  creators: readonly CreatorDetectionRecord[],
  explicitChannelId?: string | null
): CreatorDetectionResult {
  const trimmedExplicit = explicitChannelId?.trim();
  if (trimmedExplicit) {
    return {
      channelId: trimmedExplicit,
      displayName: null,
      matchedAlias: null,
      matchCount: 1,
      source: "explicit",
    };
  }

  const normalizedQuery = normalizeQueryText(rawQuery);
  if (!normalizedQuery || creators.length === 0) {
    return {
      channelId: null,
      displayName: null,
      matchedAlias: null,
      matchCount: 0,
      source: "none",
    };
  }

  const aliasesByChannel = buildAliasesByChannel(creators);
  const matches: Array<{
    record: CreatorDetectionRecord;
    matchedAlias: string;
  }> = [];

  for (const { record, aliases } of aliasesByChannel.values()) {
    const matchedAlias = aliases.find((alias) =>
      matchesWholeAlias(normalizedQuery, alias)
    );
    if (matchedAlias) {
      matches.push({ record, matchedAlias });
    }
  }

  if (matches.length !== 1) {
    return {
      channelId: null,
      displayName: null,
      matchedAlias: null,
      matchCount: matches.length,
      source: "none",
    };
  }

  const match = matches[0]!;
  return {
    channelId: match.record.channelId,
    displayName: match.record.displayName,
    matchedAlias: match.matchedAlias,
    matchCount: 1,
    source: "auto",
  };
}
