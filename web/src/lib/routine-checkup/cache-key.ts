import { normalizePastedRoutine } from "@/lib/routine-checkup/normalizer";
import type { RoutineCheckupRequestInput } from "@/lib/routine-checkup/schema";

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function normalizeRoutineCheckupCacheKey(
  input: RoutineCheckupRequestInput
): Promise<{
  cacheKey: string;
  normalizedQuery: string;
  filterSignature: string;
}> {
  const rewriteFlag = input.includeRewrite ? 1 : 0;
  const rewriteSignature = rewriteFlag === 1 ? "|rewrite=1" : "";

  if (input.mode === "quick-form") {
    const notesNorm = (input.notes ?? "")
      .trim()
      .replace(/\s+/g, " ")
      .toLowerCase();
    const exp = input.experienceLevel ?? "intermediate";
    const canonical = `quick-form|goal=${input.goal}|days=${input.daysPerWeek}|muscle=${input.priorityMuscle}|exp=${exp}|notes=${notesNorm}|rewrite=${rewriteFlag}`;
    const cacheKey = await sha256Hex(`routine-checkup::${canonical}`);
    return {
      cacheKey,
      normalizedQuery: `routine checkup ${input.goal} ${input.daysPerWeek}d ${input.priorityMuscle}`.slice(
        0,
        280
      ),
      filterSignature: `scope=routine_checkup|mode=quick-form${rewriteSignature}`,
    };
  }

  const normalizedText = normalizePastedRoutine(input.routineText)
    .replace(/\s+/g, " ")
    .toLowerCase();
  const cacheKey = await sha256Hex(
    `routine-checkup::paste::rewrite=${rewriteFlag}::${normalizedText}`
  );
  return {
    cacheKey,
    normalizedQuery: `routine checkup ${normalizedText.slice(0, 240)}`.slice(
      0,
      280
    ),
    filterSignature: `scope=routine_checkup|mode=paste${rewriteSignature}`,
  };
}
