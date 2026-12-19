# Implementation Plan: Transcript Pipeline Hardening

**Branch**: `016-transcript-pipeline-hardening` | **Date**: 2026-12-19 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from `/specs/016-transcript-pipeline-hardening/spec.md`

## Summary

Harden the scheduled YouTube creator transcript ingestion pipeline (`/pipeline`) against free-tier quota exhaustion, stranded transient failures, and slow batch throughput by:
1. Enforcing Supadata Tier 2 safeguards: mandatory `mode=native` (with HTTP `206` / `transcript-unavailable` mapped to permanent `no_transcript`), zero whole-batch cascade when a Tier 1 Apify batch fails at the batch level, and a configurable per-run cap (`SUPADATA_MAX_PER_RUN`, default `10`, plus `402`/`429` short-circuiting).
2. Adding bounded automatic retry handling for `status = 'transcript_failed'` videos (`transcript_retry_count` + `last_transcript_attempt_at` columns and partial index in `public.creator_videos`), defaulting to max `3` retries with a `24`-hour cooldown, scheduled within `--max-videos` after `transcribed` and `discovered` videos.
3. Increasing `TIER1_BATCH_SIZE` from `10` to `25` (configurable within `20..25`) and persisting `supadata_capped` and `retried_count` telemetry in `public.pipeline_runs` and Discord summaries.

## Technical Context

**Language/Version**: Python 3.12 (`requires-python = ">=3.12"`)  
**Primary Dependencies**: `requests>=2.32.0`, `pydantic>=2.0.0`, Python stdlib (zero new dependencies)  
**Storage**: Supabase PostgreSQL (`public.creator_videos`, `public.video_transcripts`, `public.pipeline_runs`) via PostgREST + Git-first SQL migration  
**Testing**: `pytest>=8.0.0` (deterministic unit tests with mocked `requests.Session` and `sleep_fn`; zero live network calls)  
**Target Platform**: GitHub Actions Ubuntu runner (`ubuntu-latest`, scheduled daily cron in `.github/workflows/ingest-youtube.yml`) + local Windows/Linux CLI  
**Project Type**: Monorepo pipeline worker (`/pipeline`) + SQL migration (`/supabase/migrations`)  
**Performance Goals**: Reduce Tier 1 Apify batch count by ≥ 50% for 45–50 video queues (2 batches of 25 vs. 5 batches of 10); stay within 300s per-batch Apify polling timeout  
**Constraints**: `$0/month` free-tier budget; never invoke paid/AI transcription (`mode=native`); 0% batch-level fallback cascade; `<= 10` Supadata requests/run by default; explicit PostgREST column projections (never `SELECT *`); zero public raw-transcript exposure  
**Scale/Scope**: 6 curated YouTube channels, up to 100 videos/day (`--max-videos=100`), 2 pipeline Python modules, 1 additive SQL migration, 2 unit test files, 1 GitHub Actions workflow, 1 `.env.example`

## Constitution Check

*GATE: Evaluated before Phase 0 research and re-checked after Phase 1 design.*

| Principle | Status | Evaluation |
|-----------|--------|------------|
| **I. Architecture & $0/Month Free-Tier First** | **PASS** | Pure `/pipeline` Python + Pydantic + `requests` changes + Git-first SQL migration; zero new dependencies, zero paid services, zero always-on compute; directly defends `$0/month` free-tier quotas. |
| **II. Scientific Integrity & Deterministic AI Pipeline** | **PASS** *(with doc-sync note)* | Strictly enforces zero paid AI speech-to-text transcription (`mode=native`), deterministic error classification, private `service_role`-only `public.video_transcripts`, and zero public raw-transcript exposure. *Note*: Constitution v2.2.0 prose still cites legacy `seemuapps <= 10` / `supreme_coder <= 25` naming, which was already superseded on `main` by `20261219150000_supadata_fallback_telemetry.sql` (`supreme_coder` Tier 1 + Supadata free-tier Tier 2); all substantive Principle II invariants are preserved, and a minor constitution text sync can be filed separately. |
| **III. Neo-Brutalist Sky Blue Design System** | **N/A** | Zero `/web` UI, token, or component changes. |
| **IV. Performance, Egress & Security Guardrails** | **PASS** | Explicit PostgREST column projections on all queries (including new `fetch_retryable_failed_videos`), partial index on `creator_videos` for retry lookups, existing RLS policies & `service_role`-only `video_transcripts` preserved, Pydantic validation on all models/configs. |
| **V. Scoped Route Discipline** | **N/A** | Zero new web page routes or Next.js Route Handlers. |
| **VI. Verification & Deterministic Code Quality** | **PASS** | Full deterministic `pytest` unit test coverage for every safeguard, retry state transition, batch size validation, and telemetry payload. Per Principle VI, purely non-UI `/pipeline` + SQL migration work MUST omit Playwright MCP browser runs. |

**Post-Design Re-Check**: All Phase 1 artifacts (`data-model.md`, `contracts/transcript-pipeline-contract.md`, `quickstart.md`) preserve 100% compliance with Principles I–VI with zero unjustified complexity or violations.

## Project Structure

### Documentation (this feature)

```text
specs/016-transcript-pipeline-hardening/
├── plan.md                                  # This file (/speckit-plan output)
├── research.md                              # Phase 0 research decisions
├── data-model.md                            # Phase 1 schema, state transitions & Pydantic models
├── quickstart.md                            # Phase 1 validation & smoke-run guide
├── contracts/
│   └── transcript-pipeline-contract.md      # Phase 1 env, provider, PostgREST & telemetry contracts
└── tasks.md                                 # Phase 2 output (/speckit-tasks - not created here)
```

### Source Code (repository root)

```text
supabase/
└── migrations/
    └── 20261219233000_transcript_pipeline_hardening.sql   # NEW: retry columns, partial index, telemetry columns

pipeline/
├── .env.example                                           # UPDATE: document new optional hardening env vars
├── ingest_apify.py                                        # UPDATE: retry queue dequeue, attempt/cooldown updates, telemetry & Discord fields
├── providers/
│   └── apify_transcripts.py                               # UPDATE: mode=native, 206 no_transcript, no batch cascade, per-run cap, TIER1_BATCH_SIZE=25
└── tests/
    ├── test_apify_waterfall.py                            # UPDATE: unit tests for US1 & US3 safeguards + 25-URL batching
    └── test_ingest_extraction.py                          # UPDATE: unit tests for US2 retry lifecycle, priority, & FR-008 telemetry

.github/
└── workflows/
    └── ingest-youtube.yml                                 # UPDATE: pass optional hardening env vars cleanly
```

**Structure Decision**: Confine all changes to the existing `/pipeline`, `/supabase/migrations`, and `.github/workflows` directories within the SBL News monorepo. No new modules, packages, or `/web` changes are needed.

## Complexity Tracking

No Constitution violations — table intentionally omitted.
