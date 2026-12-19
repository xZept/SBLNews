import type { Metadata } from "next";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Badge } from "@/components/ui/badge";
import { HubGrid } from "@/components/guidelines/hub-grid";
import { VariableDirectory } from "@/components/guidelines/variable-directory";
import {
  getLivingGuidelines,
  getPublishedAnchorStudyOptions,
} from "@/lib/queries/guidelines";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Living Evidence Matrix & Training Guidelines | SBL News",
  description:
    "Resistance-training Living Evidence Matrix organized across 3 core hubs, grounded in curated creator-video syntheses and peer-reviewed research anchors.",
};

export default async function GuidelinesPage() {
  const [guidelines, anchorStudyOptions] = await Promise.all([
    getLivingGuidelines(),
    getPublishedAnchorStudyOptions(),
  ]);

  return (
    <div className="space-y-8">
      <header className="space-y-3 border-b border-divider pb-5">
        <div className="flex items-center gap-3">
          <BrandLogo size="md" />
          <h1 className="font-pixel text-2xl sm:text-3xl font-bold uppercase tracking-tight text-ink">
            TRAINING GUIDELINES
          </h1>
        </div>
        <p className="max-w-[70ch] text-sm leading-relaxed text-body">
          {guidelines.length}-variable Living Evidence Matrix organized across 3
          core training hubs, grounded in curated creator-video syntheses and
          optional peer-reviewed DOI/PubMed anchors. Automated ingestion can
          flag Consensus Drift, but every published guideline update requires
          manual administrator review.
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-1 font-mono text-xs text-ink">
          <Badge variant="meta">GRADE A · Meta-Analytic Consensus</Badge>
          <Badge variant="rct">GRADE B · Consistent Controlled Trials</Badge>
          <Badge variant="trained">GRADE C · Emerging Evidence</Badge>
          <Badge variant="abstract">GRADE D · Preliminary / Mixed</Badge>
        </div>
      </header>

      <HubGrid guidelines={guidelines} />

      <VariableDirectory
        guidelines={guidelines}
        anchorStudyOptions={anchorStudyOptions}
      />
    </div>
  );
}
