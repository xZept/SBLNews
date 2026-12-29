import type { GuidelineConsensusSummary } from "@/lib/queries/consensus";
import type {
  AnchorStudyOption,
  GuidelineWithAnchors,
} from "@/lib/queries/guidelines";
import { GuidelinesDirectoryClient } from "@/components/guidelines/guidelines-directory-client";

interface VariableDirectoryProps {
  guidelines: GuidelineWithAnchors[];
  anchorStudyOptions?: AnchorStudyOption[];
  consensusBySlug?: Record<string, GuidelineConsensusSummary>;
}

export function VariableDirectory({
  guidelines,
  anchorStudyOptions = [],
  consensusBySlug,
}: VariableDirectoryProps) {
  return (
    <GuidelinesDirectoryClient
      guidelines={guidelines}
      anchorStudyOptions={anchorStudyOptions}
      consensusBySlug={consensusBySlug}
    />
  );
}
