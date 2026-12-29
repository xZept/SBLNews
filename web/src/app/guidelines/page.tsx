import type { Metadata } from "next";
import { BrandLogo } from "@/components/layout/brand-logo";
import { ConfidenceBadge } from "@/components/guidelines/confidence-badge";
import { HubGrid } from "@/components/guidelines/hub-grid";
import { VariableDirectory } from "@/components/guidelines/variable-directory";
import { APP_COPY } from "@/lib/copy";
import { getGuidelineConsensusMap } from "@/lib/queries/consensus";
import {
  getLivingGuidelines,
  getPublishedAnchorStudyOptions,
} from "@/lib/queries/guidelines";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Training Playbook | SBL News",
  description:
    "Plain-English resistance-training playbook organized across 3 core hubs, backed by curated creator breakdowns and human-verified research anchors.",
};

export default async function GuidelinesPage() {
  const [guidelines, anchorStudyOptions, consensusBySlug] = await Promise.all([
    getLivingGuidelines(),
    getPublishedAnchorStudyOptions(),
    getGuidelineConsensusMap(),
  ]);

  return (
    <div className="space-y-8">
      <header className="space-y-3 border-b border-divider pb-5">
        <div className="flex items-center gap-3">
          <BrandLogo size="md" />
          <h1 className="font-pixel text-2xl sm:text-3xl font-bold uppercase tracking-tight text-ink">
            {APP_COPY.playbookTitle}
          </h1>
        </div>
        <p className="max-w-[70ch] text-sm leading-relaxed text-body">
          {guidelines.length} {APP_COPY.playbookDescriptionSuffix} Hover or tap
          any confidence badge (or toggle Nerd Mode) to inspect underlying GRADE
          A–D evidence ratings.
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-1 font-mono text-xs text-ink">
          <ConfidenceBadge grade="A" />
          <ConfidenceBadge grade="B" />
          <ConfidenceBadge grade="C" />
          <ConfidenceBadge grade="D" />
        </div>
      </header>

      <HubGrid guidelines={guidelines} />

      <VariableDirectory
        guidelines={guidelines}
        anchorStudyOptions={anchorStudyOptions}
        consensusBySlug={consensusBySlug}
      />
    </div>
  );
}
