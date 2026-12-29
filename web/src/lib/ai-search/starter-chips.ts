export interface AskAiStarterChip {
  id: string;
  label: string;
  query: string;
}

/**
 * Curated gym-floor "Try Ask AI" starter chips aligned with active
 * Training Playbook guidelines and pre-warmed by `web/scripts/warm_ai_cache.ts`.
 */
export const ASK_AI_STARTER_CHIPS: readonly AskAiStarterChip[] = [
  {
    id: "weekly-sets",
    label: "Sets per week for growth?",
    query: "How many sets per week for muscle growth?",
  },
  {
    id: "drop-sets",
    label: "Are drop sets worth it?",
    query: "Are drop sets worth the fatigue?",
  },
  {
    id: "rest-periods",
    label: "How long to rest?",
    query: "How long should I rest between sets?",
  },
  {
    id: "train-to-failure",
    label: "Train every set to failure?",
    query: "Should I train every set to failure?",
  },
] as const;
