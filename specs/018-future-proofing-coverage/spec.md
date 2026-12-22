# Feature Specification: Future-Proofing Video Coverage & Creator-Specific Search

**Feature Branch**: `018-future-proofing-coverage`

**Created**: 2026-12-22

**Status**: Draft

**Input**: Handoff summary in `.specify\assessments\future-proofing\decision.md` (Option A — Minimal Operational Patch)

## Clarifications

### Session 2026-12-22

- Q: When you run an on-demand re-analysis batch on previously ingested videos, how comprehensive should the refresh be? (FR-003) → A: Option A — Always run full re-extraction (refreshing takeaways, claims, searchable text, semantic representation, and guideline variable mappings together).
- Q: When a reader asks a natural-language question naming a single curated creator with no manual channel filter selected, how should search retrieve supporting videos? (FR-008) → A: Option A — Strictly scope retrieval to that creator, with automatic fallback to unfiltered hybrid search if 0 results match.
- Q: How should stale cached AI search answers be invalidated after publishing or re-analyzing creator videos? (FR-012) → A: Option C — Both: explicit admin "Clear AI Cache" action in the review queue plus optional targeted invalidation after re-analysis batches.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Refresh Historical Video Coverage for New Variables (Priority: P1)

As a site administrator who has added new training guideline variables, I want to run an on-demand, bounded re-analysis of previously ingested creator videos using their already-stored internal transcripts so that older videos are accurately tagged under the new variables without spending additional caption credits, editing records by hand, or accidentally unpublishing live videos.

**Why this priority**: When new training guideline variables are introduced, historical videos remain invisible under those variables. Without a safe re-analysis path, the knowledge base develops coverage gaps and existing manual re-run workarounds risk taking published videos offline.

**Independent Test**: Run an on-demand re-analysis batch targeting a small set of previously published videos that have stored internal transcripts after a new guideline variable exists. Verify that those videos remain publicly visible, their summaries/claims/variable tags reflect the new variable where relevant, zero new external caption credits are consumed, and any newly proposed guideline updates appear in the admin review queue as pending proposals rather than overwriting live guidelines.

**Acceptance Scenarios**:

1. **Given** a set of previously ingested videos with stored internal transcripts and at least one newly added guideline variable, **When** an administrator triggers an on-demand re-analysis batch, **Then** each targeted video is evaluated against the current set of guideline variables and updated with relevant variable mappings without consuming any external transcript-fetching credits.
2. **Given** a targeted video is already published on the site, **When** the re-analysis run processes that video, **Then** the video remains published and visible to readers throughout and after the run.
3. **Given** a re-analysis run discovers a claim that proposes updating an existing guideline or signals consensus drift, **When** the run completes, **Then** the proposed update is routed to the administrator review queue in a pending state for human approval and live guidelines are not automatically altered.
4. **Given** a previously ingested video has no stored internal transcript (for example, a legacy or manually submitted video without one), **When** the re-analysis batch runs, **Then** the video is safely skipped, logged clearly in the run summary, and left unchanged without causing the rest of the batch to fail.
5. **Given** an administrator wants to stay within daily free-tier analysis limits, **When** triggering a re-analysis run, **Then** the administrator can bound the batch (such as limiting the maximum number of videos processed or scoping to a specific creator) so a run completes predictably without exhausting daily quotas.
6. **Given** a public reader views the website or uses AI search after a re-analysis run, **When** responses are returned, **Then** raw video transcripts remain completely private and are never displayed or returned.

---

### User Story 2 - Natural-Language Creator-Specific Search Routing (Priority: P2)

As a reader asking a natural-language question about a specific curated creator (for example, `"What does keenan do for chest?"`), I want AI search to automatically recognize the named creator and surface that creator's relevant published videos without requiring me to manually pick a channel filter, while still handling multi-creator comparisons or general questions normally.

**Why this priority**: Readers naturally include creator names or aliases inside questions. Without automatic recognition, a creator's relevant videos can be crowded out by broader catalog results, forcing extra clicks and hurting perceived answer quality.

**Independent Test**: Submit a single-creator natural-language question (using a creator's name, alias, or handle) with no manual channel filter selected, a multi-creator comparison question (such as `"Keenan vs TNF"`), and a general topic question. Verify that the single-creator query retrieves relevant published videos from that creator in the top citations, the comparison query does not exclude either creator, and the general query behaves identically to standard hybrid search.

**Acceptance Scenarios**:

1. **Given** a reader submits a natural-language AI search question that unambiguously names a single curated creator (by display name, recognized alias, or handle) with no manual channel filter selected, **When** search retrieves supporting videos, **Then** relevant published videos from that creator are prioritized or scoped into the top 5 citations used for the answer.
2. **Given** a reader submits a question naming two or more curated creators (for example, `"Keenan vs TNF"`), **When** search retrieves supporting videos, **Then** the system does not restrict retrieval to a single creator and both creators remain eligible in standard unfiltered hybrid search.
3. **Given** a reader submits a question containing no recognizable creator name or an ambiguous term, **When** search retrieves supporting videos, **Then** the system falls back cleanly to standard unfiltered hybrid search with no errors.
4. **Given** two equivalent variations of a query (for example, differing only in capitalization, extra whitespace, or trailing punctuation) and the same active filters, **When** AI search checks for a cached answer, **Then** both map to the same consistent cache key so existing cache efficiency is preserved.
5. **Given** a reader explicitly selects a manual channel filter alongside their question, **When** search executes, **Then** the reader's explicit filter selection takes precedence over automatic creator detection.
6. **Given** creator detection executes on a search query, **When** determining whether a creator is referenced, **Then** the detection runs deterministically without invoking an extra AI language-model call, preserving free-tier quotas and response speed.

---

### User Story 3 - Controllable AI Search Answer Freshness (Priority: P3)

As a site administrator who has just published new videos or completed a re-analysis batch, I want a lightweight way to invalidate stale cached AI search answers so that updated creator evidence appears immediately in search results rather than waiting for the 7–30 day cache expiration window, without causing unnecessary AI usage spikes during bulk moderation.

**Why this priority**: Readers expect AI answers to reflect newly published or updated creator content. At the same time, automatically wiping the entire cache after every individual moderation action would waste free-tier inference quotas during bulk review sessions.

**Independent Test**: Cache an AI search answer for a query, publish or re-analyze relevant creator content, trigger the freshness invalidation control, and re-run the same query. Verify that a fresh answer reflecting the newly available video evidence is generated and cached, while normal repeat queries before invalidation continue to hit the cache without consuming daily user quota.

**Acceptance Scenarios**:

1. **Given** a cached AI search answer exists for a query, **When** an administrator performs a cache invalidation action after publishing or re-analyzing content, **Then** the next request for that query generates a fresh answer using the updated published video evidence rather than returning the stale cached response.
2. **Given** an unauthenticated visitor or non-administrator member attempts to trigger cache invalidation, **When** the request is processed, **Then** the system rejects the action with no changes made to cached answers.
3. **Given** an administrator moderates or approves multiple videos in a row without explicitly triggering cache invalidation, **When** those approvals occur, **Then** cached answers are not unnecessarily thrashing or triggering extra upstream AI calls for every single approval.
4. **Given** cached answers have been invalidated and a reader asks a previously cached question, **When** the fresh answer is returned, **Then** normal daily quota rules and citation-grounding rules apply to the new synthesis, and subsequent identical queries benefit from the newly cached result.

---

### Edge Cases

- What happens when a video has a cached transcript that is empty, corrupted, or fails structured re-analysis? The run records the failure for that video, leaves its existing published data intact, and continues processing remaining videos in the batch.
- What happens when daily free-tier AI analysis quotas are hit mid-batch during a re-analysis run? The run stops gracefully or respects retry/pacing limits, preserving already-completed updates and leaving unprocessed videos intact for a later run.
- What happens when a single-creator natural-language query matches a creator who has zero published videos about the asked topic? Retrieval automatically falls back to unfiltered hybrid search so the reader still receives relevant published evidence rather than an empty result.
- What happens when a creator's name or alias overlaps with a common English word or short substring? Deterministic whole-word/phrase boundary matching avoids false-positive creator scoping on unrelated general fitness queries.
- What happens when a previously cached AI answer contains a creator name detected automatically vs. an explicit filter? Cache keys remain deterministic and consistent so readers do not receive mismatched answers for different filter states.
- What happens when an administrator clears the AI search cache during active reader traffic? In-flight requests complete cleanly, and new requests fall back to fresh retrieval and synthesis while remaining protected by per-user daily quota limits and free-tier failover.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST provide an on-demand, administrator-triggered re-analysis mode for previously ingested creator videos that reuses internally stored transcripts and consumes zero external caption-fetching credits.
- **FR-002**: The re-analysis mode MUST preserve the published visibility status of any video that is already published, ensuring live videos are never reverted to pending or hidden during re-tagging.
- **FR-003**: The re-analysis mode MUST evaluate targeted videos against the full current set of canonical guideline variables and always perform a full re-extraction (refreshing takeaways, claims, searchable text, semantic representation, and guideline variable mappings together).
- **FR-004**: Any new guideline update proposal or consensus drift alert generated during a re-analysis run MUST be queued in the pending human-in-the-loop administrator review queue and MUST NOT directly modify published guidelines.
- **FR-005**: The re-analysis mode MUST support bounded batch selection (such as limiting the number of videos processed per run and filtering by creator or video status) so administrators can operate safely within daily free-tier analysis quotas.
- **FR-006**: The re-analysis mode MUST gracefully skip previously ingested videos that lack a stored internal transcript, reporting skipped and failed items clearly without aborting the entire batch.
- **FR-007**: AI search and hybrid search preprocessing MUST deterministically (without invoking any language model) detect when a natural-language query unambiguously references a single curated creator by name, configured alias, or handle.
- **FR-008**: When a single curated creator is unambiguously detected and no manual channel filter is active, retrieval MUST strictly scope results to that creator, and MUST automatically fall back to unfiltered hybrid search if 0 matching published videos are found.
- **FR-009**: When zero creators, multiple creators, or ambiguous tokens are detected in a query, retrieval MUST fall back cleanly to standard unfiltered hybrid search without excluding relevant creators.
- **FR-010**: When a user explicitly selects a manual channel filter, the explicit filter MUST take precedence over automatic creator detection.
- **FR-011**: Query normalization for AI search caching MUST remain deterministic and consistent across equivalent query inputs and active filter states, including queries where automatic creator detection applies.
- **FR-012**: The system MUST provide a lightweight, administrator-controlled freshness mechanism for cached AI search answers that supports both an explicit admin "Clear AI Cache" action in the review queue and optional targeted invalidation when a re-analysis batch finishes.
- **FR-013**: Any manual cache invalidation action MUST be restricted strictly to verified administrators; unauthenticated visitors and standard members MUST be denied access.
- **FR-014**: Raw video transcripts MUST remain strictly private to internal processing across all re-analysis, search, and caching flows and MUST never be exposed on public pages or in search responses.
- **FR-015**: All new capabilities MUST remain within the existing 8 approved user-facing pages and 2 internal server handlers, with zero new recurring paid services or external orchestration tools.

### Key Entities *(include if feature involves data)*

- **Indexed Creator Video**: A curated science-based lifting video record with creator attribution, publication status (`published`, `pending`, etc.), structured takeaway/claims, searchable summary text, semantic representation, and mapped guideline variable identifiers.
- **Internal Video Transcript**: A private, non-public transcript record stored from earlier pipeline ingestion and reused solely for internal re-analysis without incurring extra external caption fetches.
- **Curated Creator Entry**: An allowlisted creator identity comprising canonical channel identifier, display name, handle, and recognized aliases used for deterministic query detection.
- **Guideline Variable & Drift Proposal**: Canonical training guideline variables across the three hubs, plus pending human-in-the-loop review proposals created whenever extracted or re-analyzed claims suggest a guideline update or consensus drift.
- **Cached AI Search Answer**: A shared, normalized-query-keyed synthesized response with its supporting citations and expiration timestamp, serving repeat queries without extra inference cost.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of targeted historical videos with stored internal transcripts can be evaluated and updated for newly added guideline variables through the on-demand re-analysis run with 0 manual database edits and 0 additional external caption credits spent.
- **SC-002**: 0 already-published videos are reverted to pending or hidden during any re-analysis run, while 100% of newly proposed guideline diffs land in the pending administrator review queue for human approval.
- **SC-003**: Unambiguous single-creator natural-language queries (such as `"What does keenan do for chest?"`) retrieve relevant published videos from the named creator in the top 5 AI search citations without requiring manual channel filter selection.
- **SC-004**: Multi-creator comparison queries (such as `"Keenan vs TNF"`) never exclude either referenced creator from search retrieval due to automatic single-creator detection.
- **SC-005**: After an administrator invalidates stale cached answers following a content update or re-analysis batch, 100% of subsequent requests for those updated topics reflect newly published evidence immediately instead of waiting out the 7–30 day cache lifetime.
- **SC-006**: 0 raw video transcripts are exposed in public web views, search results, or AI search responses, and 0 new paid recurring services or extra page/API routes are introduced.

## Assumptions

- The majority of active historical videos were ingested through the primary automated pipeline and therefore have stored internal transcripts available for zero-credit re-analysis.
- On-demand, bounded re-analysis batches are paced to fit comfortably within existing daily free-tier analysis quotas.
- Automatic background backfill triggered directly from the guidelines UI, retaining raw transcripts for legacy/manual-admin videos, LLM-based query rewriting, multi-creator comparison routing, search-miss analytics dashboards, and retiring legacy pipeline workflows are explicitly out of scope for this feature.
- Human-in-the-loop moderation remains mandatory before any proposed guideline update or consensus drift alert goes live on `/guidelines`.
- Existing authentication, administrator role enforcement, daily per-user AI quota protection, and Neo-Brutalist Sky Blue design conventions (including any admin control added inside `/admin/review`) remain unchanged.
