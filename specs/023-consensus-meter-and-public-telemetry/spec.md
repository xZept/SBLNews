# Feature Specification: Public Creator Consensus Meter, `/status` Telemetry & `/architecture` Tour

**Feature Branch**: `feat/prelaunch-yoonet-upgrade`

**Created**: 2026-12-29

**Status**: Approved

**Input**: Bundle 4 (`023-consensus-meter-and-public-telemetry`) — Public Creator Consensus Meter on `/guidelines` (`Training Playbook`) and inline on `/study/[id]` (`Video Breakdown`), ISR-cached public `/status` system telemetry dashboard powered by least-privilege sanitized RPCs, and a non-intrusive footer link ("For Recruiters / Architecture") opening a strictly read-only `/architecture` tour with an interactive illustrative HITL Consensus Drift preview.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Inspect Public Creator Consensus Meter on Training Playbook & Video Breakdown (Priority: P1)

A lifter reading a `Training Playbook` variable (e.g., *Training to Failure* or *Sets per Session*) or a related `Video Breakdown` sees a visual **Agreement Bar** summarizing distinct published creators (e.g., *"7 of 8 creators agree — 1 dissents"*) alongside side-by-side 1-sentence quotes linking directly to each creator's `Video Breakdown` (and `?t=` timestamp when available). Topics covered by fewer than 2 distinct creators honestly show `"Limited consensus data yet"`.

**Independent Test**: Render `ConsensusMeter` for `0`, `1`, unanimous, and split creator inputs; verify RPC returns strictly published studies and approved consensus alerts (never pending/rejected items).

### User Story 2 - View Public `/status` System Telemetry Dashboard (Priority: P1)

A lifter or engineering reviewer opens `/status` and sees live, ISR-cached operational health metrics: last scheduled GitHub Actions sync timestamp & status badge, total published videos, total indexed hours, stored `pgvector` embeddings count, active creators, active playbook variables, and rolling 7-day AI cache hit rate and average latency (with clean empty-state fallback when no recent telemetry exists).

### User Story 3 - Explore Strictly Read-Only `/architecture` Tour via Footer Link (Priority: P2)

A recruiter or technical evaluator clicks **"For Recruiters / Architecture"** in the site footer to visit `/architecture`, viewing the plain-English end-to-end architecture flow (YouTube allowlist → two-tier transcript waterfall → Gemini extraction/embeddings → 3-tier failover + caching → RLS governance) and an interactive, strictly read-only sample preview of the HITL Consensus Drift governance queue with zero admin write mutations.

## Requirements *(mandatory)*

- **FR-001**: Create audited read-only PostgreSQL RPC `public.get_public_system_status()` granted to `anon, authenticated` returning ONLY sanitized aggregates (zero error stacks, zero PII, zero raw transcripts, zero query text).
- **FR-002**: Create audited read-only PostgreSQL RPC `public.get_guideline_creator_consensus(p_guideline_slug text DEFAULT NULL)` aggregating strictly `publication_status = 'published'` studies and `status = 'approved'` drift alerts, returning at most 1 latest claim per distinct creator per guideline with optional clamped `start_seconds`.
- **FR-003**: Render `ConsensusMeter` on `/guidelines` variable cards and inline on `/study/[id]` for the video's primary matched guideline, displaying `"Limited consensus data yet"` when `< 2` distinct creators cover the topic.
- **FR-004**: Build `/status` (`revalidate = 300`) with explicit freshness timestamp and graceful fallback when telemetry rows are empty.
- **FR-005**: Add non-intrusive `<SiteFooter />` linking to `/status` and `/architecture` ("For Recruiters / Architecture"), and build strictly read-only `/architecture` with an interactive sample HITL Consensus Drift preview (zero write actions or server mutations).
- **FR-006**: Verify via live `SET LOCAL ROLE anon` RLS audit that `anon` sees zero PII, zero raw transcripts, zero pending/rejected rows, and has zero write permissions on telemetry/admin tables.
