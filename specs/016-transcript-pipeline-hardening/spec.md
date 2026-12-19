# Feature Specification: Transcript Pipeline Hardening

**Feature Branch**: `016-transcript-pipeline-hardening`  
**Created**: 2026-12-19  
**Status**: Draft  
**Input**: User description: "Define the 3 hardening requirements cleanly: Supadata safeguards (mode=native, no whole-batch cascade, per-run cap), transcript_failed retry handling, TIER1_BATCH_SIZE bump (10 → 20–25)"

## Clarifications

### Session 2026-12-19

- Q: What should the default per-run cap on secondary fallback (Supadata) transcript requests be? (FR-003) → A: `10` fallback requests per run (configurable via environment variable).
- Q: What exact default should we use for the primary transcript provider batch size? (FR-007) → A: `25` videos per batch.
- Q: How should we bound retries for `transcript_failed` videos in terms of max attempts and cooldown between attempts? (FR-004, FR-005) → A: Maximum `3` retry attempts with a `24`-hour cooldown between attempts.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Protect Fallback Caption Quota with Strict Safeguards (Priority: P1)

As a pipeline operator running on a strict \$0/month free-tier budget, I want the secondary transcript fallback provider to only fetch existing native captions, never receive an entire failed primary batch at once, and stop after a strict per-run cap so that a single primary-provider outage or large backlog cannot silently drain monthly fallback credits.

**Why this priority**: Exhausting the fallback provider's free-tier credits in a single failed run breaks cost sustainability and leaves future runs without a safety net for individual bot-blocked videos.

**Independent Test**: Can be fully tested by simulating (a) a primary batch failure, (b) a video without native captions, and (c) a run with more fallback-eligible videos than the per-run cap, verifying that zero whole-batch cascades occur, only native-caption requests are made, and fallback requests stop at the configured per-run limit.

**Acceptance Scenarios**:

1. **Given** a primary-provider batch fails at the batch level (e.g., run timeout, service outage, or invalid batch response), **When** the ingestion pipeline handles the failure, **Then** none of the videos in that batch are cascaded to the secondary fallback provider and all affected videos are recorded as failed for later retry.
2. **Given** a completed primary-provider batch returns individual videos with eligible transient/dropped errors, **When** those videos are routed to the secondary fallback provider, **Then** the fallback provider is instructed to retrieve native captions only and never trigger paid or AI-generated transcription.
3. **Given** more individual fallback-eligible videos exist in a single run than the configured per-run fallback cap, **When** the pipeline reaches the per-run cap, **Then** it stops issuing fallback requests for the remainder of the run and records remaining eligible videos as failed for future retry.

---

### User Story 2 - Automatically Retry Transient Transcript Failures with Bounded Limits (Priority: P2)

As a pipeline operator, I want videos that previously failed transcript retrieval due to transient issues (such as temporary bot checks or network errors) to be automatically retried in subsequent runs up to a bounded retry limit so that valid creator videos are not permanently stranded by a one-off failure while chronically broken videos do not loop forever.

**Why this priority**: Without retry handling, any transient failure permanently strands a video in a failed state unless an operator manually resets database rows; without a retry bound, broken videos would waste quota on every run.

**Independent Test**: Can be fully tested by seeding videos in the failed-transcript state with varying attempt counts and timestamps, running an ingestion cycle, and verifying that eligible videos are retried while videos exceeding the max-retry limit or within a cooldown window are skipped.

**Acceptance Scenarios**:

1. **Given** videos in the failed-transcript state that have not reached the maximum retry limit and satisfy any retry cooldown, **When** a scheduled ingestion run executes within its video budget, **Then** those videos are eligible for transcript retrieval alongside newly discovered videos.
2. **Given** a retried video succeeds in obtaining a transcript, **When** extraction completes, **Then** the video transitions out of the failed-transcript state into its normal processed/published workflow and clears its error state.
3. **Given** a video fails transcript retrieval repeatedly and reaches the maximum retry limit, **When** subsequent ingestion runs execute, **Then** the video is no longer automatically retried and remains flagged for optional manual inspection.
4. **Given** a video is determined to have no captions permanently (e.g., captions disabled by the creator), **When** that outcome is recorded, **Then** it is marked as permanently lacking a transcript and is never queued for retry.

---

### User Story 3 - Increase Primary Batch Size for Faster Ingestion Throughput (Priority: P3)

As a pipeline operator, I want the primary transcript provider to process 20 to 25 videos per batch instead of 10 so that each scheduled run completes faster with fewer batch startup cycles and lower per-run overhead.

**Why this priority**: Larger batches reduce actor startup overhead and wall-clock run duration, allowing the pipeline to drain backlogs more efficiently without increasing per-video cost.

**Independent Test**: Can be fully tested by submitting 50 videos to the primary transcript fetcher and verifying that they are partitioned into batches of 20–25 URLs rather than 10.

**Acceptance Scenarios**:

1. **Given** a queue of 45 discovered videos, **When** the primary transcript provider is invoked with a batch size of 20–25, **Then** the videos are grouped into 2–3 batches of at most 20–25 videos each instead of 5 batches of 10.
2. **Given** a larger primary batch of 20–25 videos completes, **When** individual items within the batch succeed, fail permanently, or have individual transient errors, **Then** each video is classified independently without losing results for successful items in the same batch.

---

### Edge Cases

- What happens when the per-run fallback cap is set to `0`? No fallback requests are issued during the run, and all fallback-eligible videos from primary batches are recorded as failed for retry.
- What happens when both newly discovered videos and retry-eligible failed videos exist in the same run? The run respects the overall per-run video budget, prioritizing or interleaving them deterministically without exceeding the total budget.
- What happens when a video fails a retry due to a permanent no-caption condition discovered on the second attempt? It immediately transitions to the permanent no-transcript state and is excluded from future retries.
- What happens when a primary batch of 20–25 videos partially succeeds (some transcripts returned, some dropped or errored)? Successful transcripts are preserved, permanent failures are marked no-transcript, and only individual eligible errors (up to the per-run fallback cap) are sent to the fallback provider.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST request only native (existing) captions from the secondary fallback transcript provider and MUST NOT allow AI-generated or paid fallback transcription modes.
- **FR-002**: System MUST NOT cascade an entire batch to the secondary fallback provider when a primary-provider batch fails at the batch level; only individual video-level failures from a completed primary batch may enter the fallback queue.
- **FR-003**: System MUST enforce a configurable per-run cap on secondary fallback provider requests defaulting to `10` requests per run; once reached, remaining fallback-eligible videos in that run MUST be recorded as failed for future retry rather than calling the fallback provider.
- **FR-004**: System MUST support bounded automatic retries for videos in the failed-transcript state, tracking retry attempts per video with a default maximum of `3` retry attempts so that videos exceeding that threshold are excluded from further automatic retries.
- **FR-005**: System MUST enforce a retry cooldown defaulting to `24` hours between failed-transcript retry attempts so that a video failing in one run is not immediately re-attempted in back-to-back runs within the cooldown window.
- **FR-006**: System MUST preserve permanent no-transcript classification so videos with disabled or absent captions are never retried and never routed to the secondary fallback provider.
- **FR-007**: System MUST group primary transcript provider requests into batches of `25` videos per batch by default (increased from `10`), configurable within the 20–25 range.
- **FR-008**: System MUST record accurate per-run telemetry (primary successes, fallback successes, fallback cap skips, and retried/failed counts) in run summaries and notifications.

### Key Entities *(include if feature involves data)*

- **Creator Video Record**: Represents a discovered creator video progressing through ingestion states (`discovered`, `transcript_failed`, `no_transcript`, processed/published), including its retry attempt count, last error message, and last attempt timestamp.
- **Ingestion Run Summary**: Represents the telemetry of a single pipeline execution, including counts of primary transcripts retrieved, fallback transcripts retrieved, fallback requests capped/skipped, retry attempts, and remaining backlog.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 0% of batch-level primary provider failures trigger secondary fallback requests across all simulated outage scenarios.
- **SC-002**: 100% of secondary fallback requests specify native-only caption retrieval, and total fallback requests per run never exceed the configured per-run cap.
- **SC-003**: Videos experiencing transient transcript failures are automatically retried on subsequent runs and either recover or stop retrying once the maximum retry limit is reached, with 0 infinite retry loops.
- **SC-004**: Primary transcript batch count for a 45–50 video queue is reduced by at least 50% compared to the prior 10-video batch size (2–3 batches instead of 5).

## Assumptions

- **Fallback per-run cap default**: A default per-run cap of 10 fallback requests (configurable via environment variable) balances recovery of occasional bot-blocked videos against monthly free-tier credit conservation.
- **Retry limit & cooldown defaults**: A default maximum of 3 retry attempts per video with at least a 24-hour cooldown (or next daily scheduled run) prevents rapid retry churn while allowing transient YouTube bot checks to clear.
- **Primary batch size default**: A default primary batch size of `25` (configurable) stays safely within the primary provider's per-run timeout and memory limits for English caption scraping.
- **Retry scheduling priority**: Newly discovered videos and retry-eligible failed videos share the existing per-run video processing budget; newly discovered videos are processed first (or up to a reserved share) so fresh creator uploads are not starved by retries.
