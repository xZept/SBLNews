# Bug Fix: CI Pipeline Verification Fails on Missing Python Dependencies

- **Slug**: unsuccessful-check
- **Fixed**: 2026-12-21T12:40:16+08:00
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

Restored the four runtime dependencies (`google-genai>=1.0.0`, `httpx>=0.27.0`, `feedparser>=6.0.11`, and `supabase>=2.10.0`) to `[project].dependencies` in `pipeline/pyproject.toml` so clean CI installations via `pip install -e ".[dev]"` satisfy all `pipeline/src/` and `pipeline/tests/` imports.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `pipeline/pyproject.toml` | modified | Restored `google-genai>=1.0.0`, `httpx>=0.27.0`, `feedparser>=6.0.11`, and `supabase>=2.10.0` to `[project].dependencies` alongside `requests>=2.32.0` and `pydantic>=2.0.0` |

## Diff Highlights

```toml
 dependencies = [
     "requests>=2.32.0",
     "pydantic>=2.0.0",
+    "google-genai>=1.0.0",
+    "httpx>=0.27.0",
+    "feedparser>=6.0.11",
+    "supabase>=2.10.0",
 ]
```

## Tests Added or Updated

- None added — existing test suite (`test_drift_alerts.py`, `test_models.py`, `test_supadata_transcripts.py`, `test_youtube_rss_fetcher.py`, and the remaining 88 tests) already covers the missing dependencies when run in a clean virtual environment.

## Local Verification

- Commands run: Fresh isolated Python 3.12 venv created in scratch directory, `pip install --upgrade pip`, `pip install -e ".[dev]"` in `pipeline/`, and `pytest -v` (then removed temp venv) → exit code `0`, **`92 passed in 12.62s`** with no dependency conflicts.
- Manual checks: None required; exact `ci-verify.yml` install and test commands executed in a clean venv.

## Deviations from Assessment

None.

## Follow-ups

- Commit and push `pipeline/pyproject.toml` to `main` to confirm the GitHub Actions `CI Verification / Pipeline Schema & Ingestion Tests` job turns green.
- Optionally address the non-fatal Node.js 20 deprecation warnings on `actions/checkout@v4` and `actions/setup-python@v5` in a separate maintenance change.
