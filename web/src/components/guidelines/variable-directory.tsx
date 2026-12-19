import type {
  AnchorStudyOption,
  GuidelineWithAnchors,
} from "@/lib/queries/guidelines";
import { GuidelinesDirectoryClient } from "@/components/guidelines/guidelines-directory-client";

interface VariableDirectoryProps {
  guidelines: GuidelineWithAnchors[];
  anchorStudyOptions?: AnchorStudyOption[];
}

export function VariableDirectory({
  guidelines,
  anchorStudyOptions = [],
}: VariableDirectoryProps) {
  return (
    <GuidelinesDirectoryClient
      guidelines={guidelines}
      anchorStudyOptions={anchorStudyOptions}
    />
  );
}
