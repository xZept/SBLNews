"use client";

import { useId, useState } from "react";
import { useAccountProfile } from "@/components/layout/account-profile-provider";
import { GuidelineVariableForm } from "@/components/guidelines/guideline-variable-form";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Check } from "@/components/ui/pixel-icons";
import type { AnchorStudyOption } from "@/lib/queries/guidelines";

export interface AdminAddVariablePanelProps {
  anchorStudyOptions: AnchorStudyOption[];
}

export function AdminAddVariablePanel({
  anchorStudyOptions,
}: AdminAddVariablePanelProps) {
  const { profile, loading } = useAccountProfile();

  const [isOpen, setIsOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const dialogTitleId = useId();

  if (loading || !profile || profile.role !== "admin") {
    return null;
  }

  function handleToggleOpen() {
    setIsOpen((prev) => {
      if (!prev) {
        setStatusMsg(null);
      }
      return !prev;
    });
  }

  function handleSuccess(result: { message: string; slug?: string }) {
    setIsOpen(false);
    setStatusMsg(
      result.slug ? `${result.message} (${result.slug})` : result.message
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={handleToggleOpen}
          aria-expanded={isOpen}
          className="font-pixel uppercase tracking-wider"
        >
          {isOpen ? "CLOSE FORM" : "+ ADD VARIABLE"}
        </Button>

        {statusMsg && !isOpen && (
          <p
            role="status"
            className="inline-flex items-center gap-1.5 rounded-sm border-2 border-accent-ink bg-badge-fulltext px-3 py-1 font-mono text-xs font-semibold text-accent-ink"
          >
            <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{statusMsg}</span>
          </p>
        )}
      </div>

      {isOpen && (
        <Card
          variant="dialog"
          role="dialog"
          aria-labelledby={dialogTitleId}
          className="p-4 sm:p-5"
        >
          <GuidelineVariableForm
            mode="create"
            anchorStudyOptions={anchorStudyOptions}
            onCancel={() => setIsOpen(false)}
            onSuccess={handleSuccess}
            dialogTitleId={dialogTitleId}
            closeAriaLabel="Close variable creation dialog"
          />
        </Card>
      )}
    </div>
  );
}
