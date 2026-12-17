# Contract: Web Routes, Hybrid Search RPC, `/api/ai-search` & Admin Server Actions (`/web`)

**Feature**: `013-creator-video-guidelines`  
**Workspace**: `/web` (Next.js 15 App Router, TypeScript Strict, Zod, Supabase SSR)

---

## 1. Approved Route Scope Contract (Constitution Principle V)

No new page routes or Next.js Route Handlers are added. All changes execute strictly inside the 8 approved pages and 2 approved Route Handlers:

| Route | Kind | Render Mode | Creator-Video Contract |
|-------|------|-------------|------------------------|
| `/` | Page | ISR (`revalidate = 3600`) + Client HUD | Paginated (`10–12`/page) curated creator video feed with attribution, takeaway, hub/variable/anchor badges, upvote/discussion counts, and `"Ask AI"` island; zero raw transcripts |
| `/study/[id]` | Page | Dynamic SSR | Official `youtube-nocookie.com/embed/{youtube_video_id}` player, channel attribution + outbound YouTube link, structured non-verbatim claims, optional `DOI`/`PubMed` research anchor links, and nested discussion thread; zero raw transcripts |
| `/guidelines` | Page | ISR (`revalidate = 3600`) | 3-column `CORE EVIDENCE HUBS` grid and 19 canonical variables (`INDEXED VARIABLES`) with evidence grades, practical prescriptions, attributed creator-video & peer-reviewed anchors, and changelog |
| `/search` | Page | Dynamic SSR + Client `"Ask AI"` | Unlimited public hybrid FTS + `pgvector` search with deterministic Hub, Variable, Channel, and `Research Anchored` filters + authenticated `"Ask AI"` synthesis |
| `/methodology` | Page | Static | Updated `PILLAR 01–05` transparency documentation covering the 6-channel curated allowlist, native-only captions, zero public raw transcripts, deterministic hybrid retrieval, and HITL 19-variable governance |
| `/admin/review` | Page | Dynamic SSR (`requireAdminPage`) | Manual Creator Video URL submission control + Monthly Caption Credit meter + Consensus Drift 19-variable diff review cards + Pending Creator Videos moderation table |
| `/profile` | Page | Dynamic SSR | Authenticated user settings + upvoted/commented/viewed creator-video history |
| `/profile/[id]` | Page | Dynamic SSR | Public commenter profile + comment/upvote history on creator videos |
| `/auth/callback` | Route Handler | Dynamic | Unchanged Google & GitHub OAuth session callback |
| `/api/ai-search` | Route Handler | Dynamic | Creator-video-grounded synthesis (`GET` quota status; `POST` SSE/JSON 3-tier failover) |

---

## 2. Database RPC Contracts

### 2.1 `public.search_studies_hybrid`
Updated deterministic Reciprocal Rank Fusion (`tsvector` + `pgvector` cosine) search over `public.studies` (`publication_status = 'published'`).

**Parameters**:
```sql
public.search_studies_hybrid(
  query_text text DEFAULT '',
  query_embedding vector(768) DEFAULT NULL,
  filter_hub public.guideline_hub_type DEFAULT NULL,
  filter_guideline_slug text DEFAULT NULL,
  filter_channel_id text DEFAULT NULL,
  filter_research_anchored_only boolean DEFAULT NULL,
  filter_trained_only boolean DEFAULT NULL,
  match_limit int DEFAULT 20
)
```

**Return Columns (Egress-Safe Summary Projection — excludes `embedding`, `claims_search_text`, and any raw transcript)**:
`id`, `youtube_video_id`, `channel_id`, `creator_name`, `channel_url`, `title`, `publication_year`, `published_at`, `primary_url`, `video_embed_url`, `duration_seconds`, `primary_hub`, `matched_guideline_slugs`, `summary_takeaway`, `research_anchors`, `has_research_anchor`, `cites_meta_analysis`, `cites_human_rct`, `is_trained_population`, `upvote_count`, `comment_count`, `hybrid_score`.

### 2.2 `public.reserve_supadata_credit` & `public.finalize_supadata_credit`
`SECURITY DEFINER` (`SET search_path = ''`, revoked from `PUBLIC`/`anon`/`authenticated`, executable only by `service_role`):
- `reserve_supadata_credit(p_youtube_video_id text, p_video_url text, p_source public.video_ingestion_source_type, p_submitted_by uuid DEFAULT NULL, p_monthly_cap int DEFAULT 95)` -> returns `(allowed boolean, ledger_id uuid, used_this_month int, monthly_cap int, reason text)`.
- `finalize_supadata_credit(p_ledger_id uuid, p_status public.video_ingestion_status_type, p_credits_charged int, p_video_title text DEFAULT NULL, p_study_id uuid DEFAULT NULL, p_detail_message text DEFAULT NULL)` -> returns `void`.

---

## 3. `/api/ai-search` Request & Response Contract

### 3.1 `POST /api/ai-search` Request Body (`AiSearchRequestSchema`)
```json
{
  "q": "How many sets per session maximize hypertrophy before junk volume?",
  "hub": "Program Design & Volume",
  "guidelineSlug": "sets-per-session",
  "channelId": "UCSoSg7Zhjsjl1-Vo7coevDA",
  "researchAnchoredOnly": false,
  "trainedOnly": false
}
```
- `q`: required string (`3..300` trimmed chars).
- Optional deterministic filters (`hub`, `guidelineSlug`, `channelId`, `researchAnchoredOnly`, `trainedOnly`) fold into `normalizeAiQueryKey` for shared 7/30-day TTL cache keys.

### 3.2 Grounded Synthesis & Citation Invariants (FR-011, SC-005)
- Assembled prompt context from top `3–5` retrieved creator videos (`title`, `creator_name`, `publication_year`, `summary_takeaway`, `extracted_claims`, `limitations`, `research_anchors`) is deterministically truncated strictly `< 2,000` tokens.
- Citations `[S1]`..`[S5]` resolve 1-to-1 to published creator video items (`id`, `youtube_video_id`, `creator_name`, `title`, `published_at`, `primary_url`, `primary_hub`, `matched_guideline_slugs`, `summary_takeaway`, `research_anchors`).
- If `0` creator videos match, quota is refunded and `mode: "no_matching_studies"` is returned with zero fabricated fitness advice.
- Zero raw transcript text exists anywhere in prompt inputs or SSE/JSON outputs.

---

## 4. `/admin/review` Server Action Contracts (`web/src/lib/actions/moderation.ts`)

All actions verify caller privileges via `assertAdmin()` (`UNAUTHORIZED` / `FORBIDDEN` rejected before touching business logic) and validate inputs with Zod.

### 4.1 `submitCreatorVideoUrlAction(input)` (New — FR-009, FR-010)
- **Input (`SubmitCreatorVideoUrlSchema`)**:
  ```ts
  {
    videoUrl: string; // Valid YouTube long-form watch/share/live URL (rejects /shorts/)
    researchAnchorUrls?: string[]; // Optional 0..5 DOI or PubMed URLs attached by admin
  }
  ```
- **Execution Flow**:
  1. Parse 11-char `youtube_video_id`; reject if `/shorts/` or invalid host.
  2. Check if `youtube_video_id` already exists in `public.studies` (return duplicate notice with link if present).
  3. Resolve video title & channel attribution via YouTube oEmbed (`0` Supadata credits).
  4. Reserve `1` monthly caption credit via `reserve_supadata_credit` (`source = 'manual_admin'`, cap `< 100`). If cap reached, return `{ ok: false, error: "QUOTA_DEFERRED", message: "..." }`.
  5. Fetch native transcript via `GET https://api.supadata.ai/v1/transcript?url=...&mode=native&text=true`. If missing native captions, finalize ledger as `skipped_no_captions` and return `{ ok: false, error: "NO_NATIVE_CAPTIONS", message: "Video skipped: no native captions available (AI speech-to-text fallback disabled)." }` (US4 Scenario 2).
  6. Run structured Gemini extraction + `768`-dim embedding in memory, discard raw transcript, insert `public.studies` (`publication_status = 'pending'`, `ingestion_source = 'manual_admin'`) and any `public.consensus_drift_alerts` (`status = 'pending'`), finalize ledger as `processed`, dispatch Discord webhook notification if configured, and `revalidatePath("/admin/review")`.
- **Success Result**:
  ```ts
  {
    ok: true;
    studyId: string;
    diffsQueued: number;
    creditsUsedThisMonth: number;
    message: string;
  }
  ```

### 4.2 `resolveConsensusDriftAction(input)` (Updated — FR-008)
- Pre-populates editable fields in `ConsensusDriftCard` from `proposed_consensus_summary`, `proposed_practical_prescription`, and `proposed_evidence_grade`, plus optional `addedResearchAnchors`.
- On `decision === "approved"`, updates `public.guidelines` (`consensus_summary`, `practical_prescription`, `evidence_grade`, `anchor_study_ids`, `research_anchors`, `changelog`, `updated_at`), marks alert `'approved'`, and revalidates `/`, `/guidelines`, `/study/${trigger_study_id}`, and `/admin/review`.
- On `decision === "dismissed"`, marks alert `'dismissed'` without mutating `public.guidelines`.

### 4.3 `moderateStudyAction(input)` (Updated for Creator Videos)
- Approves (`published`) or rejects (`rejected`) pending creator videos in `/admin/review`, optionally updating admin-attached `research_anchors`, and revalidates `/`, `/search`, `/study/${studyId}`, and `/admin/review`.
