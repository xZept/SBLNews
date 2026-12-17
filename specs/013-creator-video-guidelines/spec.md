# Feature Specification: Creator-Video-Driven Guideline Updates

**Feature Branch**: `013-creator-video-guidelines`  
**Created**: 2026-12-17  
**Status**: Draft  
**Input**: User description: "Use the handoff summary in .specify/assessments/creator-video-guidelines/decision.md to specify the approved creator-video-guidelines concept."

## Clarifications

### Session 2026-12-17

- Q: Which specific YouTube creator channels should be included in the Phase 1 curated allowlist, and do their combined monthly long-form uploads stay under 100 videos per month? → A: Option A with 6 curated YouTube channels (`UCSoSg7Zhjsjl1-Vo7coevDA`, `UCZMLNVZW6RVGzyYOfos4TYg`, `UCPGKTqWgO_XtDOL1ECRRmKg`, `UC2vtoPWPQ9monjgRl_yZR5w`, `UCnZH_HMJwxseGWN1qyG4Y1g`, `UCGlWEW-B0qyCGaq0FUgWLEw`), staying under 100 long-form videos/month.

- Q: What target admin review turnaround time and acceptable false-positive diff rate should define success for the admin review queue? → A: Resolve queued diffs within 48 hours with a `<= 20%` false-positive diff rate.

- Q: What should happen to existing legacy academic paper records when the main feed and AI search corpus switch to curated creator videos? → A: Option B — permanently delete legacy academic paper records, while preserving commenting, sharing, and upvoting capabilities on the new creator-video feed items.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Curated Creator Video Feed & Attribution-First Discovery (Priority: P1)

Evidence-based lifters visiting the main feed and detail pages can browse newly published long-form videos from an owner-curated list of science-based lifting creators. Each feed item displays creator/channel attribution, publication date, concise non-verbatim takeaways, candidate training-variable tags, optional peer-reviewed research anchor links, and a link to the original video. Opening a detail page presents an official embedded video player alongside structured claims and discussion, without ever exposing raw video transcripts.

**Why this priority**: Replacing the primary feed corpus with curated creator videos is the core value proposition of the pivot, delivering timely, practical training syntheses directly to readers while respecting creator attribution and content ownership.

**Independent Test**: Can be fully tested by ingesting captioned long-form videos from the curated creator allowlist and verifying that they appear on the main feed and detail pages with official embeds, attribution, structured takeaways, optional research links, and zero raw transcript exposure.

**Acceptance Scenarios**:

1. **Given** a curated creator publishes a new long-form video with native captions, **When** the scheduled ingestion runs, **Then** the video is indexed with a concise non-verbatim summary, extracted training claims, creator attribution, publication date, and direct link to the original video, and appears in the main feed.
2. **Given** a visitor opens a creator video's detail page, **When** the page loads, **Then** the visitor sees the official embedded video player, structured training claims, optional peer-reviewed research anchor links (when cited or attached), and community discussion, with no raw transcript text rendered or accessible.
3. **Given** a curated creator publishes a short-form clip (e.g., Shorts) rather than a long-form video, **When** the scheduled ingestion polls the channel, **Then** the short-form clip is excluded from automated long-form ingestion.

---

### User Story 2 - Expanded 19-Variable Living Guidelines & HITL Diff Review (Priority: P1)

Administrators can view and govern an expanded Living Evidence Matrix covering 19 canonical training variables organized across 3 hubs (*Program Design & Volume*, *Execution, Selection & Intensity*, and *Recovery, Nutrition & Progress*). When an ingested creator video contains claims relevant to any of the 19 variables, the system drafts a reviewable guideline diff / consensus drift alert in the admin review queue. Published training guidelines never change automatically; an administrator must explicitly inspect, edit if needed, and approve or reject each proposed diff before it is published.

**Why this priority**: Translating creator-video claims into living guideline updates—safeguarded by mandatory human-in-the-loop (HITL) approval—is the primary operational goal of the feature.

**Independent Test**: Can be tested by ingesting a creator video whose claims map to one or more of the 19 canonical variables, verifying a draft diff appears in the admin review queue without altering live guidelines, and confirming that approving the diff updates the corresponding guideline while rejecting it leaves live guidelines unchanged.

**Acceptance Scenarios**:

1. **Given** a visitor opens the Living Guidelines directory, **When** the page renders, **Then** all 19 canonical training variables are organized under the 3 core hubs with their current evidence grades, practical guidance, optional research anchor links, and last-updated changelog.
2. **Given** an ingested creator video makes a claim that maps to one of the 19 canonical variables and differs from or updates current guidance, **When** extraction completes, **Then** a reviewable guideline diff (consensus drift alert) is queued in the admin review interface and the live published guideline remains unchanged.
3. **Given** an administrator reviews a queued guideline diff, **When** the administrator explicitly approves it, **Then** the corresponding published guideline and changelog are updated with attribution to the supporting creator video; **When** the administrator rejects it, **Then** the diff is dismissed and the published guideline remains unchanged.

---

### User Story 3 - Creator-Video-Grounded Search & AI Synthesis (Priority: P2)

Visitors can search the indexed creator-video corpus using keyword, semantic, and deterministic filters without an account, while signed-in members can invoke AI-assisted search synthesis grounded exclusively in the top retrieved creator videos. AI synthesis responses cite the retrieved creator videos inline (plus any optional research anchor links), respect per-user daily quota limits, and never expose raw transcripts or ungrounded general fitness advice.

**Why this priority**: Readers need to query across the new creator-video corpus and receive citation-grounded answers tied to the indexed videos rather than retired academic abstracts.

**Independent Test**: Can be tested by running public keyword/semantic/filter queries and authenticated AI synthesis queries against the indexed creator-video corpus, verifying inline creator citations, quota enforcement, and absence of retired academic-only results or raw transcripts.

**Acceptance Scenarios**:

1. **Given** a visitor enters a training question or keyword on the main feed or search page, **When** they run a standard search, **Then** matching indexed creator videos are returned deterministically without requiring sign-in or consuming AI quota.
2. **Given** an authenticated member triggers AI-assisted synthesis for a training question, **When** relevant creator videos exist in the index, **Then** the response synthesizes an answer grounded strictly in the top 3–5 retrieved creator videos with inline source citations and zero raw transcript dumps.
3. **Given** an authenticated member triggers AI-assisted synthesis for a query with no supporting indexed creator videos, **When** retrieval returns no relevant matches, **Then** the system declines to fabricate citations or provide ungrounded general fitness advice.

---

### User Story 4 - Manual Creator Video URL Submission & Review Alerts (Priority: P2)

Administrators can manually submit an ad-hoc creator video URL directly inside the admin review interface for one-off processing (such as a video missed by scheduled polling or a specific video outside routine channel polling). Additionally, when new creator videos or guideline diffs are queued for review, administrators receive timely Discord webhook notifications so they can triage updates promptly.

**Why this priority**: Manual URL submission provides an immediate, low-cost escape hatch for ad-hoc videos while automated social scraping and mobile drop channels remain deferred to later phases, and Discord alerts keep HITL review responsive.

**Independent Test**: Can be tested by submitting a valid captioned video URL in the admin review interface, confirming it is queued/processed into claims and candidate guideline diffs, and verifying a Discord notification is dispatched when reviewable items are queued.

**Acceptance Scenarios**:

1. **Given** an administrator is signed into the admin review interface, **When** they submit a valid captioned creator video URL, **Then** the system processes the video through the same structured extraction and 19-variable diff-drafting pipeline and surfaces the resulting item and any proposed diffs in the review queue.
2. **Given** an administrator submits a video URL that lacks native captions, **When** caption retrieval detects no native captions, **Then** the system skips expensive AI speech-to-text transcription and records a clear status indicating the video was skipped/deferred due to missing native captions.
3. **Given** scheduled or manual ingestion queues new reviewable creator videos or guideline diffs, **When** the run completes, **Then** a concise notification is sent to the configured Discord webhook summarizing the queued items for review.

---

### User Story 5 - Retiring Academic Literature Primary Ingestion (Priority: P3)

Automated primary ingestion of academic papers from PubMed, OpenAlex, and journal RSS feeds is retired so that the system operates solely on curated science-based lifting creator videos (with optional peer-reviewed research anchor links attached by creators or administrators) within `$0/month` free-tier limits.

**Why this priority**: Retiring the legacy academic ingestion pipeline eliminates redundant quota/maintenance overhead and aligns the entire product corpus with the approved creator-video strategy.

**Independent Test**: Can be tested by running the scheduled ingestion workflow and verifying that no academic literature sources are polled, while the main feed and search corpus serve curated creator videos.

**Acceptance Scenarios**:

1. **Given** the scheduled ingestion workflow runs, **When** source polling executes, **Then** only the curated YouTube creator channel allowlist is polled and zero requests are made to PubMed, OpenAlex, or journal RSS feeds.
2. **Given** a creator cites a peer-reviewed study in their video or an administrator attaches a DOI/PubMed link during review, **When** the video or guideline is published, **Then** the optional research anchor link is preserved and displayed alongside the creator video or guideline entry.

---

### Edge Cases

- **Missing Native Captions**: What happens when a newly published curated creator video has no native or auto-generated captions? The system MUST NOT invoke paid or high-cost AI speech-to-text fallback transcription; it MUST skip/defer the video and log the reason without consuming fallback credits.
- **Transient Channel Feed Errors**: What happens when a curated channel's feed returns a transient error (e.g., intermittent 404/500)? The system MUST retry with bounded backoff and gracefully catch up on subsequent scheduled runs without failing the entire batch for other channels.
- **Uncurated Creators**: What happens if someone attempts to ingest or surface a video from a channel outside the curated allowlist without explicit administrator submission? Automated polling MUST ignore channels outside the curated allowlist.
- **Monthly Caption Quota Protection**: What happens as monthly caption usage approaches the free-tier cap (`100` credits/month)? The system MUST track/bound usage within the `< 100` native credits/month budget and halt or defer remaining videos rather than incurring paid overages.
- **Zero-Diff Videos**: What happens when an ingested creator video does not contain claims that alter any of the 19 canonical training variables? The video MAY still be indexed for the main feed and search, while no unnecessary guideline diff is queued.
- **Unauthorized Access to Admin Submission & Review**: What happens when a non-admin or unauthenticated user attempts to submit a URL or approve/reject a guideline diff? The system MUST reject the request with an authorization error.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST retire automated primary ingestion from PubMed, OpenAlex, and journal RSS feeds, permanently delete existing legacy academic paper records, and replace the public main feed and search/AI-synthesis corpus with curated science-based lifting creator videos that retain full community capabilities (commenting, sharing, and upvoting).
- **FR-002**: System MUST poll the owner-curated Phase 1 YouTube creator allowlist (`UCSoSg7Zhjsjl1-Vo7coevDA`, `UCZMLNVZW6RVGzyYOfos4TYg`, `UCPGKTqWgO_XtDOL1ECRRmKg`, `UC2vtoPWPQ9monjgRl_yZR5w`, `UCnZH_HMJwxseGWN1qyG4Y1g`, `UCGlWEW-B0qyCGaq0FUgWLEw`) on a scheduled basis, filtering for long-form videos (excluding short-form clips) and handling transient feed errors with bounded retries.
- **FR-003**: System MUST retrieve transcripts exclusively from native/auto-generated captions (`1` credit per video within the `< 100` credits/month free-tier cap) and MUST skip/defer videos lacking native captions rather than invoking AI speech-to-text fallback transcription.
- **FR-004**: System MUST treat raw video transcripts strictly as internal, ephemeral processing inputs and MUST NEVER display, return, or expose raw transcripts on any public page, search/AI response, or unauthenticated query.
- **FR-005**: System MUST extract structured, non-verbatim summaries, training claims, optional referenced peer-reviewed research anchor links, and candidate mappings to the 19 canonical training variables for each processed video.
- **FR-006**: System MUST present indexed creator videos with attribution-first embeds (official embedded video player, creator/channel name, publication date, direct link to the original video, and optional research anchor links).
- **FR-007**: System MUST organize the Living Guidelines directory into 19 canonical training variables grouped across 3 core hubs:
  1. **Program Design & Volume** (How Many Days Per Week Should You Train; Best Training Split For Your Schedule; Optimal Training Frequency; Adjusting Frequency for Experienced Lifters / Individualising Muscle Training Frequency; Sets per Session; Training Volume and Experience; Exercise Order and Muscle Prioritisation)
  2. **Execution, Selection & Intensity** (Maximalist vs Minimalist Exercise Selection; Principles of Exercise Selection; Optimal Rep Ranges for Hypertrophy; Training Intensity and Reps in Reserve; Training to Failure and Long-Term Progress; Managing Fatigue Within a Session; Optimal Session Length)
  3. **Recovery, Nutrition & Progress** (Managing Training Fatigue; Pain, Injury and Recovery; Expected Rates of Progress; Nutrition, Sleep and Stress Management; Supplementation)
- **FR-008**: System MUST draft reviewable guideline diffs (`Consensus Drift` alerts) in the admin review queue whenever extracted creator-video claims map to any of the 19 canonical variables and propose an update or conflict with current guidance, and MUST NEVER mutate published guidelines without explicit human-in-the-loop (HITL) administrator approval.
- **FR-009**: System MUST provide a manual creator video URL submission control inside the admin review interface (restricted to authenticated administrators) that processes submitted URLs through the same caption, extraction, and diff-drafting workflow.
- **FR-010**: System MUST dispatch a Discord webhook notification when new creator videos or candidate guideline diffs are queued for administrator review.
- **FR-011**: System MUST power public keyword/semantic/filtered search and authenticated AI-assisted search synthesis (retaining existing 3-tier AI failover, daily quota limits, and citation grounding) exclusively over the indexed creator-video corpus.
- **FR-012**: System MUST operate within `$0/month` recurring infrastructure and API cost with zero always-on compute servers, excluding automated Instagram/TikTok scraping and Telegram mobile drop workflows from this Phase 1 scope.

### Key Entities *(include if feature involves data)*

- **Curated Creator Channel**: Represents an allowlisted science-based lifting YouTube creator channel (channel identifier, display name, active status, polling metadata).
- **Creator Video Item**: Represents an indexed long-form creator video (external video identifier, channel reference, title, publication date, embed/source URL, concise non-verbatim summary, extracted claims, optional research anchor links, publish/review status). Raw transcripts are never persisted for public serving.
- **Training Hub**: Represents one of the 3 top-level guideline categories (*Program Design & Volume*, *Execution, Selection & Intensity*, *Recovery, Nutrition & Progress*).
- **Canonical Training Variable**: Represents one of the 19 standardized training topics linked to a Training Hub (slug, title, current published guidance, evidence grade, optional research anchor links, last-updated timestamp).
- **Guideline Diff (Consensus Drift Alert)**: Represents a pending HITL review item proposing an update to a Canonical Training Variable based on one or more Creator Video Items (target variable, supporting video reference, proposed change summary/diff, review status: pending/approved/dismissed, reviewer decision metadata).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: `>= 90%` of newly published, natively captioned long-form videos from the curated creator allowlist are transcribed, mapped to relevant canonical variables, and surfaced in the main feed and/or admin review queue within one scheduled ingestion cycle (baseline: `0%`).
- **SC-002**: Monthly recurring infrastructure, database, AI inference, and transcript API spend remains `$0/month`, with native transcript consumption strictly `< 100` credits per month and zero paid fallback transcription usage.
- **SC-003**: `0` published guideline mutations occur without explicit administrator approval in the admin review queue, and `0` raw video transcripts are exposed on public pages or search responses.
- **SC-004**: Administrators resolve queued creator-video guideline diffs within 48 hours of ingestion, with a false-positive diff rate of `<= 20%`.
- **SC-005**: Authenticated AI search synthesis responses cite only indexed creator videos (and their optional attached research links) with `100%` of cited sources verifiable against published feed items.

## Assumptions

- Curated science-based lifting YouTube channels reliably include native or auto-generated captions on their long-form uploads, making native-only caption retrieval viable for Phase 1.
- Combined monthly long-form uploads across the Phase 1 curated channel roster stay below `100` videos/month, fitting within the free-tier native transcript quota.
- Intermittent feed errors from automated polling are transient and recover within subsequent scheduled runs without requiring anti-bot proxies or paid scraping services.
- Existing authentication, role-based access control, daily AI quota enforcement, 3-tier AI failover, and Neo-Brutalist design system rules remain in place and are reused across the updated creator-video surfaces.
- Automated Instagram/TikTok polling, Apify scraping, and Telegram mobile URL drop are intentionally deferred to Phase 2/3 and are out of scope for this specification.
