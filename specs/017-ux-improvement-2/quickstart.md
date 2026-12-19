# Quickstart Validation Guide: User & Admin UX Improvements (Round 2)

**Feature**: `017-ux-improvement-2` | **Date**: 2026-12-20

This guide provides runnable validation scenarios to verify all 5 user stories end-to-end across database migrations, `/web`, `/pipeline`, and live browser inspection (Playwright MCP).

---

## Prerequisites

- Node.js 20+ and npm installed in `web/`
- Python 3.12+ and `pytest` installed in `pipeline/`
- Supabase project / local DB with sequential SQL migrations applied (including the new migration for synchronized channel RPCs and the 25 standardized `public.guidelines` rows)
- Admin account configured (`profiles.role = 'admin'`) for `/admin/review` and `/guidelines` edit checks

---

## 1. Automated Static & Unit Verification

### `/web` Typecheck, Lint & Vitest Suite
```powershell
cd web
npm run typecheck
npm run lint
npm test
```
**Expected outcome**:
- `tsc --noEmit` exits 0 with zero type errors.
- `next lint` exits 0 with zero errors.
- `vitest run` passes all tests, including new unit tests for:
  - `BulkModerateStudiesSchema` and `bulkModerateStudiesAction` (RBAC, validation, partial failure reporting)
  - `CreateCuratedChannelSchema`, `UpdateCuratedChannelSchema`, and synchronized channel actions (duplicate/malformed rejection, default `isActive = true`)
  - `resolveGuidelineLabel` (canonical lookup + fallback)
  - `FilterBar` dynamic variable count and `"Clear filters"` visibility/reset
  - `GuidelinesDirectoryClient` client-side search, hub filtering, whitespace/case insensitivity, and empty-state reset

### `/pipeline` Pytest Suite
```powershell
cd pipeline
pytest
```
**Expected outcome**:
- All `pytest` tests pass, including updated tests verifying that:
  - Newly added and custom variable slugs present in the live `guidelines` list are accepted in prompt generation and extraction validation (`ingest_apify.py` and `src/extraction/gemini_extractor.py`).
  - Unrecognized slugs absent from the live `guidelines` list are dropped cleanly.

---

## 2. Live Browser Verification via Playwright MCP (Dark & Light Themes)

Start the local Next.js dev server:
```powershell
cd web
npm run dev
```

Verify the following flows in Playwright MCP (`browser_navigate`, `browser_snapshot`, `browser_take_screenshot`, `browser_console_messages`, `browser_network_requests`) in **both** default Deep-Void Dark (`#070A12`) and opt-in Light (`[data-theme="light"]`) themes:

### Scenario A — `/` Feed Dynamic Counts, Canonical Badges & Clear Filters (US4, US5)
1. Navigate to `http://localhost:3000/`.
2. Confirm variable dropdown shows `All 25 Variables` (zero hardcoded `"19"`).
3. Confirm feed card variable badges display canonical display names (e.g., `Nutrition & Energy Balance`, `Exercise Order and Muscle Prioritization`) rather than raw title-cased slugs.
4. Confirm `"Clear filters"` is hidden when no filters are active.
5. Select a hub pill, a channel, and a variable; confirm `"Clear filters"` appears. Click it and verify all active filters reset to default in one click.

### Scenario B — `/guidelines` 25 Standardized Variables & Client-Side Filtering (US3, US4, US5)
1. Navigate to `http://localhost:3000/guidelines`.
2. Confirm header and directory counts reflect `25` active variables (zero `"19"`), including all 5 new SBL variables and both `Nutrition & Energy Balance` and `Sleep & Stress Management`.
3. Type `"lengthened"` (and `"  TEMPO  "`) into the quick search input; confirm cards filter instantaneously with zero network requests.
4. Type `"nonexistent-query-xyz"`; confirm the empty state appears with a working reset button.
5. Select each hub filter pill and verify only that hub's variables remain visible.
6. As admin, open the Edit Variable modal on `Individualized Training Frequency` (slug `adjusting-frequency-experienced`, previously 87 chars) and save without manually shortening the name; confirm it saves cleanly and `/guidelines#adjusting-frequency-experienced` resolves.

### Scenario C — `/admin/review` Bulk Moderation, Curated Channels & Updated Copy (US1, US2, US4)
1. Navigate to `http://localhost:3000/admin/review` as an authenticated admin.
2. Confirm zero occurrences of `"19"`, `"Supadata"`, `"Native Captions Only"`, or `"Scheduled RSS"` in the rendered UI copy.
3. **Bulk Moderation**:
   - Confirm bulk action buttons are disabled when 0 rows are selected.
   - Select 2+ pending videos (or click current-page Select All), click **Approve Selected** (or **Reject Selected**), and verify the confirmation dialog displays the exact action and count.
   - Cancel the dialog and verify selection is preserved and no status changed.
   - Confirm the dialog and verify succeeded rows leave the queue and the per-item outcome summary displays exact counts (and keeps any failed item visible for retry).
4. **Curated Channels**:
   - Submit an invalid channel ID (e.g., `bad-id`) or duplicate channel ID and verify inline field validation rejects it cleanly.
   - Add a valid new channel (`UC...`, Display Name, `@handle`, Active = On default), reload `/admin/review`, and verify it persists in the Curated Channels panel and appears in the `/` channel filter dropdown.
   - Rename an existing placeholder channel and toggle `is_active`; reload and verify persistence across both `public.curated_channels` and `public.creators`.

### Scenario D — Theme & Console Audit (SC-007)
- Capture screenshots in both Deep-Void Dark and Light themes across `/`, `/guidelines`, and `/admin/review`.
- Confirm zero prohibited purple/violet/indigo hues, zero blurry drop-shadows, sharp Neo-Brutalist geometry, and zero unexpected console or network errors.
