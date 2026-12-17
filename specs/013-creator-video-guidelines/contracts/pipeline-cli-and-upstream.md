# Contract: Pipeline CLI, Upstream Polling & Structured Extraction (`/pipeline`)

**Feature**: `013-creator-video-guidelines`  
**Workspace**: `/pipeline` (Python 3.12+, Pydantic v2, `httpx`, `feedparser`, `google-genai`, `supabase`)

---

## 1. CLI Command Schemas (`python -m src.cli`)

### 1.1 Scheduled Curated Allowlist Ingestion (`ingest`)
Replaces legacy PubMed/OpenAlex/journal RSS ingestion (FR-001, FR-002).

```text
python -m src.cli ingest [--lookback-days 7] [--max-videos 20] [--monthly-credit-cap 95] [--dry-run]
```

| Flag | Type | Default | Contract Behavior |
|------|------|---------|-------------------|
| `--lookback-days` | `int` (`1..30`) | `7` | Only consider `UULF` RSS items with `published_at >= today - lookback_days` |
| `--max-videos` | `int` (`1..50`) | `20` | Hard per-run cap on newly transcribed videos |
| `--monthly-credit-cap` | `int` (`1..99`) | `95` | Enforced `< 100` Supadata native credits/month ceiling |
| `--dry-run` | `bool` | `false` | Polls `UULF` feeds and logs candidate long-form videos without calling Supadata, Gemini, Supabase writes, or Discord |

**Exit Codes**:
- `0`: Run succeeded (including graceful per-channel transient error isolation or `deferred_quota_cap` halt).
- `1`: Fatal configuration or validation error (e.g., missing required env vars when not `--dry-run`).

### 1.2 Single-URL Ad-Hoc Ingestion (`ingest-url`)
Provides CLI parity with `/admin/review` manual submission (FR-009).

```text
python -m src.cli ingest-url <youtube_url> [--publish] [--dry-run]
```

- Validates `<youtube_url>` against canonical YouTube long-form URL forms (`youtube.com/watch?v={11}`, `youtu.be/{11}`, `youtube.com/live/{11}`; rejects `/shorts/`).
- Defaults `publication_status` to `'pending'` unless `--publish` is explicitly passed.

---

## 2. Upstream HTTP Contracts

### 2.1 YouTube Long-Form Atom RSS (`UULF`)
- **Request**: `GET https://www.youtube.com/feeds/videos.xml?playlist_id=UULF{channel_id[2:]}`
- **Headers**: `User-Agent: SBLNews-Ingestion/2.0 (+https://github.com/sblnews)`
- **Retry Policy**: Max `3` attempts on HTTP `404`, `429`, `500`, `502`, `503`, `504` or `httpx.TimeoutException` (`10s` timeout; `1.5s`, `3.0s`, `6.0s` backoff). Failure after 3 attempts logs warning, increments `curated_channels.consecutive_failures`, and continues to next channel (Edge Case 2).
- **Short-Form Exclusion**: Reject any entry whose `<link>` contains `/shorts/`.

### 2.2 Supadata Native-Only Transcript Endpoint
- **Request**:
  ```http
  GET https://api.supadata.ai/v1/transcript?url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3D{video_id}&mode=native&text=true&lang=en
  x-api-key: ${SUPADATA_API_KEY}
  Accept: application/json
  ```
- **Mandatory Guardrail (FR-003, SC-002)**: `mode=native` MUST always be present and immutable in code (`mode=auto` and `mode=generate` are forbidden).
- **Responses**:
  - `200 OK` with `{"content": "<non-empty string>", "lang": "..."}`: Process transcript in-memory only; finalize ledger as `processed` (`credits_charged = 1`).
  - `206 Partial Content` / `404 Not Found` / `200 OK` with empty `content`: Skip video without fallback; finalize ledger as `skipped_no_captions` with `credits_charged = 0` by default (`1` only if response header `x-credits-used` equals `1`).
  - **Ephemeral Privacy Rule (FR-004)**: Raw `content` MUST NOT be logged, written to disk, included in exception tracebacks, or persisted to any Supabase column.

### 2.3 Discord Review Alert Webhook
- **Condition (FR-010)**: Dispatched once at end of run (or after manual URL submission) ONLY when `queued_pending_videos > 0` OR `queued_drift_alerts > 0` AND `DISCORD_WEBHOOK_URL` is configured.
- **Request**: `POST ${DISCORD_WEBHOOK_URL}` (`Content-Type: application/json`, `5s` timeout)
- **Payload Schema**:
  ```json
  {
    "username": "SBL News HITL Queue",
    "embeds": [
      {
        "title": "New Creator Video Review Items Queued",
        "color": 3718648,
        "fields": [
          { "name": "Consensus Drift Diffs", "value": "2 pending", "inline": true },
          { "name": "Pending Videos", "value": "1 pending", "inline": true },
          { "name": "Monthly Caption Credits", "value": "14 / 95 used", "inline": true },
          { "name": "Items", "value": "• **Creator Name** — *Video Title* (`sets-per-session`, `optimal-rep-ranges-hypertrophy`)" }
        ]
      }
    ]
  }
  ```

---

## 3. Gemini Structured Extraction Schema (`CreatorVideoExtractionSchema`)

Executed via `gemini-3.5-flash-lite` (`response_mime_type="application/json"`, `temperature=0.1`).

```json
{
  "primary_hub": "Program Design & Volume | Execution, Selection & Intensity | Recovery, Nutrition & Progress",
  "summary_takeaway": "2-3 concise, non-verbatim sentences summarizing the creator's core practical synthesis.",
  "extracted_claims": [
    {
      "claim": "Non-verbatim practical or mechanistic training claim stated in the video.",
      "variable_slug": "sets-per-session",
      "evidence_context": "Synthesizes dose-response per-session hypertrophy diminishing returns beyond ~6-8 hard sets."
    }
  ],
  "limitations": [
    "Scope caveat or population boundary noted in the video (1 to 5 items)."
  ],
  "matched_guideline_slugs": ["sets-per-session", "managing-intra-session-fatigue"],
  "cites_meta_analysis": true,
  "cites_human_rct": true,
  "is_trained_population": true,
  "referenced_dois_or_pmids": ["10.1007/s40279-024-02000-1"],
  "proposed_guideline_diffs": [
    {
      "guideline_slug": "sets-per-session",
      "drift_type": "update_proposal | conflict_detected",
      "drift_rationale": "Explains why this video materially updates or conflicts with the current published guideline baseline.",
      "supporting_claims": ["Non-verbatim claim backing this diff."],
      "proposed_practical_prescription": "3-8 hard sets / muscle / session (cap ~6-8 before diminishing hypertrophy returns)",
      "proposed_consensus_summary": "Drafted non-verbatim updated consensus summary for administrator review."
    }
  ]
}
```

**Deterministic Post-Extraction Validation Rules**:
1. Any `variable_slug`, `matched_guideline_slugs` entry, or `proposed_guideline_diffs[].guideline_slug` not in the 19 active `public.guidelines` slugs is deterministically stripped.
2. `referenced_dois_or_pmids` merged with regex-extracted `doi.org/...` and `pubmed.ncbi.nlm.nih.gov/...` links from the YouTube video description are normalized into `research_anchors: [{label, url, doi, pubmed_id}]`.
3. `proposed_guideline_diffs` writes exclusively to `public.consensus_drift_alerts` (`status = 'pending'`) and NEVER mutates `public.guidelines`.
