# Problem Definition: Home Page Visual Hierarchy, Spatial Layout & Backdrop Remediation

- **Slug**: ui-remediation
- **Created**: 2026-11-30T19:36:18+08:00
- **Inputs used**: intake.md | research.md

## Problem Statement

On desktop and wide viewports, visitors landing on the home research feed (`/`) experience a visually boxed, cramped layout: the hero backdrop is constrained inside a narrow container instead of spanning the full screen width with the intended `space.png` scene, brand logo prominence and immediate search placement below the title are lacking, and the Top Users leaderboard is stranded as a narrow `260px` block beneath the entire study feed rather than sitting beside a wide, balanced research feed across the full website width.

## Affected Users & Stakeholders

- **Users (Visitors & Readers on `/`)**: Experience cramped horizontal framing on desktop viewports, cannot immediately locate the search input right beneath the hero title/subtitle, and must scroll past the entire 12-study feed to see the Top Users leaderboard.
- **Users (Community Contributors)**: Lose visibility for their Aura leaderboard rankings because the Top Users card is pushed to the bottom of the page instead of appearing alongside the primary feed.
- **Stakeholders (Project Owner)**: Provided `web/public/img/space.png` and requested targeted layout remediation after reviewing the `009-retro-rpg-gallery-ui` redesign; holds decision authority over visual presentation and Constitution v1.4.0 alignment.

## Goals

- Present a full-screen-width hero backdrop on `/` using `web/public/img/space.png` with stronger brand logo prominence and immediate search accessibility beneath the title area.
- Restore side-by-side spatial hierarchy on desktop so the Top Users card sits on the left next to a wider, majority-width research feed.
- Utilize the full website width with balanced outer whitespace so the page feels spacious and well-proportioned without looking cramped, while preserving existing study-card content, reading comfort, and core functionality.

## Non-Goals

- Changing backend schemas, database queries, ISR caching behavior, `/api/ai-search` contracts, or authentication/RBAC logic.
- Redesigning the internal content structure of individual study cards, filter mechanics, or secondary routes (`/guidelines`, `/methodology`, `/study/[id]`, `/profile`, `/admin/review`) beyond any shared layout container impact.
- Introducing new external UI/icon/animation libraries or violating Constitution Principle I ($0/month free-tier) or Principle III anti-vibecoding rules (no purple/violet/indigo hues, glassmorphism, or blurry drop-shadows).

## Success Metrics

- **Full-width hero coverage**: The `/` hero backdrop spans `100%` of the viewport width on desktop and mobile without horizontal overflow (baseline: currently capped at `max-w-5xl` / `1024px`).
- **Above-the-fold brand & search visibility**: Enlarged brand logo and search input are both visible in the hero region directly beneath the title area on initial desktop load (baseline: logo is `32x32` in `TopNav` only; search input sits below the hero and below two filter rows).
- **Side-by-side desktop proportion**: On desktop (`lg+`), Top Users sits on the left beside the research feed, with the feed occupying the majority (`>= 70%`) of the content row width and balanced outer whitespace across the full website width (baseline: stacked vertically inside `max-w-4xl` / `896px`).
- **Zero functional or test regressions**: 100% of existing `/web` typechecks, lint checks, and unit tests pass, and all existing `/` feed, filter, pagination, and Ask AI controls remain operable (baseline: `0` regressions permitted).
- **Qualitative visual balance** *(qualitative)*: Project owner confirms the page uses ample whitespace without feeling cramped or overly stretched.

## Cost of Inaction

If left unchanged, the `/` landing page ships with a `260px` Top Users card orphaned at the bottom of the page, an unused `316.9 KB` `space.png` asset in the repository, boxed horizontal margins that underutilize desktop screen width, and a search bar buried below filter rows rather than anchored beneath the hero title.

## Open Questions

- [NEEDS CLARIFICATION: Should `BrandLogo` be enlarged in `TopNav`, added prominently inside the hero section, or both — and at what target size?]
- [NEEDS CLARIFICATION: Does "below the title and title" mean placing only the search bar (input + `SEARCH` / `ASK AI`) directly beneath the `SBL NEWS` title and subtitle inside the hero, or moving the full `FilterBar` there?]
- [NEEDS CLARIFICATION: Should `web/public/img/space.png` span edge-to-edge only across the top hero section (blending into `#070A12`), or serve as a full-page backdrop behind the entire `/` route?]
- [NEEDS CLARIFICATION: Should `space.png` (`316.9 KB`) be optimized (e.g., WebP `<= 150 KB`) and Constitution v1.4.0 updated to reflect `space.png` and the wider `/` layout beyond `max-w-4xl`?]
- [NEEDS CLARIFICATION: What target outer container width and whitespace padding should define "full website width" with "ample whitespace" on desktop (e.g., `1280px` / `1440px` / fluid with `px-6`–`px-12`)?]
