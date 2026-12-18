# External HTTP & Pydantic Schema Contracts

**Feature**: `015-youtube-creator-ingestion`  
**Date**: 2026-12-19  
**Transport Constraint**: Native Python `requests` + Pydantic v2 only (zero third-party scraper, Google, Supabase, or LLM SDKs).

---

## 1. Apify API v2 Two-Tier Transcript Waterfall Contract

### Authentication Rule (Mandatory)
- Header on every request:
  ```http
  Authorization: Bearer <APIFY_TOKEN>
  Content-Type: application/json
  ```
- **PROHIBITED**: `?token=<APIFY_TOKEN>` query parameter MUST NEVER appear in any URL.

### Tier 1 Primary Actor (`seemuapps~youtube-transcript-scraper`)
- **Endpoint**: `POST https://api.apify.com/v2/acts/seemuapps~youtube-transcript-scraper/run-sync-get-dataset-items`
- **Batch Constraint**: Strictly `1 <= len(videoUrls) <= 10` per request (`FR-006`).
- **Request JSON Body**:
  ```json
  {
    "videoUrls": [
      "https://www.youtube.com/watch?v=jNQXAC9IVRw"
    ],
    "languages": [
      "en"
    ],
    "preferManualCaptions": true,
    "proxyMode": "auto"
  }
  ```
- **Response Classification Matrix**:
  1. **Success**: Item contains non-empty English transcript segments -> normalize to `NormalizedTranscript(provider="seemuapps", ...)`.
  2. **Permanent Failure (`no_transcript` — NEVER routed to Tier 2)**:
     - Item reports captions disabled/unavailable (e.g., error/status matching `subtitles are disabled`, `captions disabled`, `no transcript`, `transcripts disabled`, `no captions available`), OR
     - Item includes `availableLanguages` (non-empty list of language codes/objects) and **none** starts with `"en"` (case-insensitive, e.g. `"en"`, `"en-US"`, `"en-GB"`, `"en-orig"`).
  3. **Transient Failure (Routed to Tier 2)**:
     - Apify HTTP status `408`, `429`, `500`, `502`, `503`, `504` or `requests.RequestException` (`Timeout`, `ConnectionError`), OR
     - Item reports proxy/network/rate-limit/bot-check failure, OR
     - **Dropped URL**: Input video ID was sent in `videoUrls`, but no matching item was returned in the JSON array response.

### Tier 2 Fallback Actor (`supreme_coder~youtube-transcript-scraper`)
- **Endpoint**: `POST https://api.apify.com/v2/acts/supreme_coder~youtube-transcript-scraper/run-sync-get-dataset-items`
- **Batch Constraint**: `1 <= len(urls) <= 25` per request (`FR-006`), containing **only** transient failures from Tier 1.
- **Request JSON Body**:
  ```json
  {
    "urls": [
      {
        "url": "https://www.youtube.com/watch?v=jNQXAC9IVRw"
      }
    ],
    "outputFormat": "json"
  }
  ```
- **Response Classification**:
  - Valid non-empty English transcript segments -> normalize to `NormalizedTranscript(provider="supreme_coder", ...)`.
  - Explicit permanent no-caption indicator -> `no_transcript`.
  - HTTP error, timeout, dropped URL, or empty/error payload -> `transcript_failed` with descriptive `last_error`.

### Normalized Pydantic Transcript Contract (Identical Across Tier 1 & Tier 2)

```python
class NormalizedTranscriptSegment(BaseModel):
    text: str = Field(min_length=1)
    start: float = Field(ge=0.0)
    duration: float = Field(ge=0.0)

class NormalizedTranscript(BaseModel):
    external_video_id: Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{11}$")]
    provider: Literal["seemuapps", "supreme_coder"]
    is_auto_generated: bool = False
    segments: list[NormalizedTranscriptSegment] = Field(min_length=1)
```

---

## 2. YouTube Data API v3 REST Contract

Base URL: `https://www.googleapis.com/youtube/v3` (Header `x-goog-api-key: <YOUTUBE_API_KEY>` or standard `key` param over HTTPS):

1. **Channel Metadata & Uploads Playlist Resolution (`channels.list`)**:
   - `GET /channels?part=snippet,contentDetails&id=<comma_separated_channel_ids>&maxResults=50`
   - Maps `items[].snippet.title` -> `display_name`, `items[].snippet.customUrl` -> `handle`, `items[].contentDetails.relatedPlaylists.uploads` -> `uploads_playlist_id`.
2. **Uploads Enumeration (`playlistItems.list`)**:
   - `GET /playlistItems?part=contentDetails,snippet&playlistId=<uploads_playlist_id>&maxResults=50[&pageToken=<token>]`
   - Extracts `contentDetails.videoId` and `contentDetails.videoPublishedAt`.
3. **Exact Duration & Metadata Batch Lookup (`videos.list`)**:
   - `GET /videos?part=contentDetails,snippet&id=<up_to_50_video_ids>`
   - Parses ISO-8601 `contentDetails.duration` (`PT#H#M#S`) deterministically into integer `duration_seconds`.

---

## 3. Google Gemini `v1beta` REST Contract

Base URL: `https://generativelanguage.googleapis.com/v1beta`  
Authentication Header: `x-goog-api-key: <GEMINI_API_KEY>`

### Structured Extraction (`gemini-3.5-flash-lite`)
- **Endpoint**: `POST /models/gemini-3.5-flash-lite:generateContent`
- **Retry & Quota Exhaustion Policy**: Apply up to 3 exponential-backoff retries (`2^n` seconds + jitter) on transient HTTP `429` / `503`. Treat Gemini `RESOURCE_EXHAUSTED` / daily-limit errors or exhausted `429` retries as daily quota exhaustion, breaking cleanly (`exit 0`) while preserving prior progress and already-transcribed `video_transcripts` rows.
- **Request Body**:
  ```json
  {
    "systemInstruction": {
      "parts": [{"text": "<non-verbatim SBL extraction + sponsor/banter exclusion prompt>"}]
    },
    "contents": [
      {
        "role": "user",
        "parts": [{"text": "<video metadata + 19 canonical guideline baselines + in-memory transcript text>"}]
      }
    ],
    "generationConfig": {
      "responseMimeType": "application/json",
      "responseJsonSchema": { "...": "Pydantic model_json_schema()" },
      "temperature": 0.1
    }
  }
  ```
- **Validated Pydantic Response Fields**:
  - `is_actionable_training_advice: bool` (`false` when video is exclusively sponsor reads, lifestyle/cereal banter, or coaching-business advice)
  - `references_visual_context: bool` (`true` when understanding key claims depends on visual demonstrations/graphs shown on screen)
  - `primary_hub: Literal["Program Design & Volume", "Execution, Selection & Intensity", "Recovery, Nutrition & Progress"] | None`
  - `summary_takeaway: str | None` (`20..650` chars when actionable)
  - `extracted_claims: list[ExtractedClaim]` (0 when non-actionable; `1..8` mapped to canonical 19 variable slugs when actionable)
  - `limitations: list[str]`
  - `matched_guideline_slugs: list[GuidelineSlugStr]`
  - `cites_meta_analysis: bool`, `cites_human_rct: bool`, `is_trained_population: bool`
  - `referenced_dois_or_pmids: list[str]`
  - `proposed_guideline_diffs: list[ProposedGuidelineDiff]`

### Semantic Vector Embedding (`gemini-embedding-001`)
- **Endpoint**: `POST /models/gemini-embedding-001:embedContent`
- **Invoked ONLY when**: `is_actionable_training_advice == true` (built strictly from non-verbatim `title + creator_name + summary_takeaway + claims_search_text`; zero raw transcript text).
- **Request Body**:
  ```json
  {
    "content": {"parts": [{"text": "<non-verbatim summary + claims>"}]},
    "outputDimensionality": 768
  }
  ```

---

## 4. Supabase PostgREST Explicit Projection Contract

Base URL: `{SUPABASE_URL}/rest/v1`  
Headers:
```http
apikey: <SUPABASE_SERVICE_ROLE_KEY>
Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>
Content-Type: application/json
```

### Mandatory Zero-`SELECT *` Rule
Every PostgREST query MUST explicitly list projected columns in `?select=...` (no bare reads, no `*`, and no `Prefer: return=representation` without `?select=`):

| Table | Operation | Explicit `select` Projection |
|-------|-----------|------------------------------|
| `creators` | Fetch target channels | `select=id,creator_slug,display_name,platform,handle,youtube_channel_id,uploads_playlist_id,is_active` |
| `creators` | Update resolved metadata | `Prefer: return=minimal` (or `select=id,uploads_playlist_id,display_name,handle`) |
| `creator_videos` | Check latest / existing IDs | `select=external_video_id,published_at,status` |
| `creator_videos` | Dequeue `discovered` batch | `select=id,creator_id,external_video_id,title,description,published_at,duration_seconds&status=eq.discovered&order=published_at.desc&limit=<max_videos>` |
| `creator_videos` | Count remaining backlog | `HEAD /creator_videos?select=id&status=eq.discovered` with `Prefer: count=exact` |
| `video_transcripts` | Upsert private segments | `on_conflict=video_id` with `Prefer: resolution=merge-duplicates,return=minimal` |
| `video_transcripts` | Read cached segments on `transcribed` resume | `select=video_id,provider,is_auto_generated,segments&video_id=in.(...)` |
| `guidelines` | Fetch 19 canonical baselines | `select=id,slug,hub,variable_name,evidence_grade,consensus_summary,practical_prescription` |
| `guideline_diffs` | Upsert proposed HITL diffs | `on_conflict=creator_video_id,guideline_id` with `Prefer: resolution=merge-duplicates,return=minimal` |
| `pipeline_runs` | Insert run telemetry | `select=id` with `Prefer: return=representation` |

---

## 5. Discord Webhook Telemetry Contract (`FR-010`)

- **Endpoint**: `POST <DISCORD_WEBHOOK_URL>`
- **Payload**: Compact JSON embed reporting:
  - `Tier 1 (seemuapps)`: `<seemuapps_ok>`
  - `Tier 2 (supreme_coder)`: `<supreme_coder_ok>`
  - `No Transcript / Failed`: `<no_transcript> / <transcript_failed>`
  - `Pending Review / Skipped Irrelevant`: `<pending> / <skipped_irrelevant>`
  - `Remaining Discovered Backlog`: `<remaining_discovered>`
  - `Duration`: `<finished_at - started_at>` (and quota-stop note if Gemini daily cap was reached cleanly)
