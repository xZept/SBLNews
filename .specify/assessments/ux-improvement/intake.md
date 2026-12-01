# Idea Intake: Guidelines & Admin Review Queue UX Improvements

- **Slug**: ux-improvement
- **Created**: 2026-12-01T17:18:55+08:00
- **Source**: pasted text
- **Type**: improvement

## Idea (as captured)

> The current guidelines webpage allows admins to add variables but does not allow admins to edit or delete existing ones. I want to allow admins to update or deletre existing variables. Then, I also want to add/update the following:
> 1. Pagination on admin review queue (apply item 2 design).
> 2. Improve pagination UI, the current one only allows moving back and forth. I want the users to be able to select a page (5 pages closest to current one shown) and allow users to move to end or beginning. I also want them to add a custom number to jump to that page.
> 3. On admin review queue's attach commentary section, make selecting a target published study's UI/UX to make it more user friendly. Do the same when selecting an anchor study when adding or updating a variable.

## Restated

This proposal adds edit and delete capabilities for existing variables on the guidelines webpage, introduces pagination to the admin review queue, and upgrades the pagination UI across the app to support direct page selection (showing the 5 closest pages), jumping to the first/last page, and entering a custom page number. It also aims to improve the UI/UX for selecting a target published study in the admin review queue's attach commentary section and for selecting an anchor study when adding or updating a variable.

## Origin & Context

- **Raised by**: [NEEDS CLARIFICATION: User / project stakeholder via direct prompt]
- **Trigger**: [NEEDS CLARIFICATION: Missing variable management actions and usability limitations in current pagination and study selection UIs]

## First-Glance Unknowns

- [NEEDS CLARIFICATION: What permissions/RLS policies or backend constraints apply to updating or deleting existing guideline variables (e.g., cascade effects on studies or commentaries)?]
- [NEEDS CLARIFICATION: Which pages/components currently use the existing pagination UI that should be updated alongside the admin review queue?]
- [NEEDS CLARIFICATION: What specific pain points exist in the current target published study and anchor study selectors (e.g., searchability, filtering, display fields, dataset size)?]
- [NEEDS CLARIFICATION: What page size and edge-case behaviors (e.g., invalid custom page numbers, total pages < 5) are expected for the new pagination UI?]
