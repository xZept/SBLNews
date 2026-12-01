import { readFileSync } from "node:fs";
import path from "node:path";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { StudySearchSelector } from "../src/components/ui/study-search-selector";
import {
  filterStudyOptions,
  formatStudyOptionLabel,
  mergeStudySelectorOptions,
  type StudySelectorOption,
} from "../src/lib/study-selector";

vi.mock("../src/lib/actions/moderation", () => ({
  addSecondaryCommentaryAction: vi.fn(),
}));

import { SecondaryCommentaryForm } from "../src/components/admin/secondary-commentary-form";

const SAMPLE_STUDIES: StudySelectorOption[] = [
  {
    id: "study-1",
    title: "Effects of Weekly Resistance Training Volume on Muscle Hypertrophy",
    journal: "Sports Medicine",
    publication_year: 2024,
  },
  {
    id: "study-2",
    title: "Proximity to Failure and Strength Gains in Trained Lifters",
    journal: "Journal of Strength and Conditioning Research",
    publication_year: 2023,
  },
  {
    id: "study-3",
    title: "Protein Timing Around Resistance Exercise: A Meta-Analysis",
    journal: "British Journal of Sports Medicine",
    publication_year: 2022,
  },
];

describe("filterStudyOptions", () => {
  it("returns all options when query is empty or whitespace-only", () => {
    expect(filterStudyOptions(SAMPLE_STUDIES, "")).toEqual(SAMPLE_STUDIES);
    expect(filterStudyOptions(SAMPLE_STUDIES, "   \t\n  ")).toEqual(
      SAMPLE_STUDIES
    );
  });

  it("matches case-insensitively across title, journal, and publication_year", () => {
    expect(filterStudyOptions(SAMPLE_STUDIES, "hypertrophy")).toEqual([
      SAMPLE_STUDIES[0],
    ]);
    expect(filterStudyOptions(SAMPLE_STUDIES, "BRITISH JOURNAL")).toEqual([
      SAMPLE_STUDIES[2],
    ]);
    expect(filterStudyOptions(SAMPLE_STUDIES, "2023")).toEqual([
      SAMPLE_STUDIES[1],
    ]);
  });

  it("supports multi-token matching across different fields", () => {
    expect(filterStudyOptions(SAMPLE_STUDIES, "trained 2023")).toEqual([
      SAMPLE_STUDIES[1],
    ]);
    expect(
      filterStudyOptions(SAMPLE_STUDIES, "sports medicine 2024 volume")
    ).toEqual([SAMPLE_STUDIES[0]]);
  });

  it("returns an empty array when no study matches all tokens", () => {
    expect(filterStudyOptions(SAMPLE_STUDIES, "hypertrophy 2022")).toEqual([]);
    expect(filterStudyOptions(SAMPLE_STUDIES, "nonexistent")).toEqual([]);
  });

  it("formats study option labels with title, journal, and year", () => {
    expect(formatStudyOptionLabel(SAMPLE_STUDIES[0])).toBe(
      "Effects of Weekly Resistance Training Volume on Muscle Hypertrophy (Sports Medicine · 2024)"
    );
  });
});

describe("StudySearchSelector", () => {
  it("renders WAI-ARIA combobox attributes and selected study label", () => {
    const html = renderToStaticMarkup(
      React.createElement(StudySearchSelector, {
        id: "anchor-study",
        name: "primaryAnchorStudyId",
        options: SAMPLE_STUDIES,
        value: "study-2",
        onChange: () => {},
      })
    );

    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-controls="anchor-study-listbox"');
    expect(html).toContain('aria-autocomplete="list"');
    expect(html).toContain('aria-haspopup="listbox"');
    expect(html).toContain('name="primaryAnchorStudyId"');
    expect(html).toContain(
      formatStudyOptionLabel(SAMPLE_STUDIES[1])
    );
  });

  it("renders clear button only when allowClear is true, value is non-empty, and not disabled", () => {
    const withClear = renderToStaticMarkup(
      React.createElement(StudySearchSelector, {
        id: "clearable",
        options: SAMPLE_STUDIES,
        value: "study-1",
        onChange: () => {},
        allowClear: true,
      })
    );
    expect(withClear).toContain('aria-label="Clear selected study"');

    const withoutClear = renderToStaticMarkup(
      React.createElement(StudySearchSelector, {
        id: "non-clearable",
        options: SAMPLE_STUDIES,
        value: "study-1",
        onChange: () => {},
        allowClear: false,
      })
    );
    expect(withoutClear).not.toContain('aria-label="Clear selected study"');

    const emptyValue = renderToStaticMarkup(
      React.createElement(StudySearchSelector, {
        id: "empty-clearable",
        options: SAMPLE_STUDIES,
        value: "",
        onChange: () => {},
        allowClear: true,
      })
    );
    expect(emptyValue).not.toContain('aria-label="Clear selected study"');

    const disabledClearable = renderToStaticMarkup(
      React.createElement(StudySearchSelector, {
        id: "disabled-clearable",
        options: SAMPLE_STUDIES,
        value: "study-1",
        onChange: () => {},
        allowClear: true,
        disabled: true,
      })
    );
    expect(disabledClearable).not.toContain(
      'aria-label="Clear selected study"'
    );
  });

  it("renders aria-invalid when ariaInvalid is true", () => {
    const html = renderToStaticMarkup(
      React.createElement(StudySearchSelector, {
        id: "invalid-study",
        options: SAMPLE_STUDIES,
        value: "",
        onChange: () => {},
        ariaInvalid: true,
      })
    );

    expect(html).toContain('aria-invalid="true"');
  });

  it("defines default empty state message, wrapped option layout, and keyboard navigation", () => {
    const source = readFileSync(
      path.resolve(
        __dirname,
        "../src/components/ui/study-search-selector.tsx"
      ),
      "utf8"
    );

    expect(source).toContain('emptyMessage = "No matching studies found"');
    expect(source).toContain("whitespace-normal break-words");
    expect(source).toContain('role="listbox"');
    expect(source).toContain('role="option"');
    expect(source).toContain('"ArrowDown"');
    expect(source).toContain('"ArrowUp"');
    expect(source).toContain('"Home"');
    expect(source).toContain('"End"');
    expect(source).toContain('"Enter"');
    expect(source).toContain('"Escape"');
  });

  it("replaces native study <select> in SecondaryCommentaryForm with StudySearchSelector", () => {
    const html = renderToStaticMarkup(
      React.createElement(SecondaryCommentaryForm, {
        studies: SAMPLE_STUDIES,
      })
    );

    expect(html).toContain('id="commentary-study"');
    expect(html).toContain('role="combobox"');
    expect(html).not.toContain('<select id="commentary-study"');
    expect(html).not.toContain('aria-label="Clear selected study"');
  });

  it("merges missing guideline anchorStudies into preloaded options without duplicates", () => {
    const extraStudy: StudySelectorOption = {
      id: "study-outside-top-50",
      title: "Older Meta-Analysis Outside Top 50",
      journal: "Journal of Sports Sciences",
      publication_year: 2019,
    };

    const merged = mergeStudySelectorOptions(SAMPLE_STUDIES, [
      SAMPLE_STUDIES[1],
      extraStudy,
      extraStudy,
    ]);

    expect(merged).toHaveLength(4);
    expect(merged[0]).toEqual(extraStudy);
    expect(merged.map((s) => s.id)).toEqual([
      "study-outside-top-50",
      "study-1",
      "study-2",
      "study-3",
    ]);
  });

  it("guards Escape key handling between StudySearchSelector listbox and AdminVariableCardActions modal", () => {
    const selectorSource = readFileSync(
      path.resolve(
        __dirname,
        "../src/components/ui/study-search-selector.tsx"
      ),
      "utf8"
    );
    const modalSource = readFileSync(
      path.resolve(
        __dirname,
        "../src/components/guidelines/admin-variable-card-actions.tsx"
      ),
      "utf8"
    );

    expect(selectorSource).toContain("e.stopPropagation()");
    expect(selectorSource).toContain("e.nativeEvent.stopPropagation()");
    expect(modalSource).toContain("event.defaultPrevented");
    expect(modalSource).toContain("mergeStudySelectorOptions");
  });
});
