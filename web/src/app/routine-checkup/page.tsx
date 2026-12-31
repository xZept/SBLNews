import type { Metadata } from "next";
import { BrandLogo } from "@/components/layout/brand-logo";
import { RoutineCheckupClient } from "@/components/routine-checkup/routine-checkup-client";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = {
  title: "Routine Checkup v2 — Volume Analytics & Workout Audit | SBL News",
  description:
    "Audit your weekly lifting split with direct-sets-only volume analytics, deterministic v2 split tweaks, Training Playbook citations, Hevy/Strong CSV exports, and saved splits.",
};

export default function RoutineCheckupPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="space-y-2 border-b border-divider pb-5">
        <div className="flex flex-wrap items-center gap-3">
          <BrandLogo size="md" />
          <h1 className="font-pixel text-2xl font-bold uppercase tracking-tight text-ink sm:text-3xl">
            ROUTINE CHECKUP
          </h1>
          <Badge variant="accent">ANALYTICS • V2 • KEEP/TWEAK/CUT</Badge>
        </div>
        <p className="max-w-[70ch] text-sm leading-relaxed text-body">
          Paste your weekly workout split or answer 3 quick questions to inspect
          direct-sets-only volume, antagonist ratios, deterministic v2 tweaks,
          Hevy/Strong/Markdown exports, and Playbook-grounded coaching.
        </p>
      </header>

      <RoutineCheckupClient />
    </div>
  );
}
