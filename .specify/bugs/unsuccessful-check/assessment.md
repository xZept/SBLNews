# Bug Assessment: CI Pipeline Verification Fails on Missing Python Dependencies

- **Slug**: unsuccessful-check
- **Created**: 2026-12-21T12:35:46+08:00
- **Source**: pasted text
- **Verdict**: valid
- **Severity**: high

## Report (verbatim or summarized)

> CI Verification / Pipeline Schema & Ingestion Tests (push) Failing after 10s fail when pushin github commits

Corroborated from GitHub Actions workflow `.github/workflows/ci-verify.yml` runs #31–#34 on `main` (most recently run `50514997384` at commit `ece81b6`): the `Pipeline Schema & Ingestion Tests` job fails during `pytest -v` collection with exit code 2 after ~10 seconds.

## Symptom

On every push to `main` (starting with commit `213c5be`), the `CI Verification / Pipeline Schema & Ingestion Tests` job fails during pytest collection with 4 `ModuleNotFoundError` errors (`httpx` and `google`), whereas the expected behavior is for `pip install -e ".[dev]"` followed by `pytest -v` to install all required dependencies and pass all 92 pipeline tests.

## Reproduction

1. Create a fresh Python 3.12 virtual environment (matching the clean `ubuntu-latest` runner in `.github/workflows/ci-verify.yml`).
2. From `pipeline/`, run `pip install -e ".[dev]"`.
3. Run `pytest -v`.
4. Observe pytest aborting during collection with 4 `ImportError` / `ModuleNotFoundError` failures:
   - `tests/test_drift_alerts.py:4`: `ModuleNotFoundError: No module named 'httpx'`
   - `tests/test_models.py:5` -> `src/extraction/embeddings.py:1`: `ModuleNotFoundError: No module named 'google'`
   - `tests/test_supadata_transcripts.py:1`: `ModuleNotFoundError: No module named 'httpx'`
   - `tests/test_youtube_rss_fetcher.py:2`: `ModuleNotFoundError: No module named 'httpx'`

*(Note: Running `pytest -v` in the existing local `pipeline/.venv` passes 92/92 tests because that virtualenv still has the previously declared packages installed.)*

## Suspected Code Paths

- `pipeline/pyproject.toml:10-13` — Commit `213c5be` (`feat: add youtube ingestion`) removed `google-genai>=1.0.0`, `httpx>=0.27.0`, `feedparser>=6.0.11`, and `supabase>=2.10.0` from `[project].dependencies`, leaving only `requests>=2.32.0` and `pydantic>=2.0.0`.
- `.github/workflows/ci-verify.yml:30-42` — Runs `pip install -e ".[dev]"` and `pytest -v` in a clean environment using `pipeline/pyproject.toml`.
- `pipeline/tests/test_drift_alerts.py:4`, `pipeline/tests/test_supadata_transcripts.py:1`, `pipeline/tests/test_youtube_rss_fetcher.py:2` — Directly import `httpx` at module import time.
- `pipeline/src/extraction/embeddings.py:1` and `pipeline/src/extraction/gemini_extractor.py` — Import `from google import genai` (imported transitively by `pipeline/tests/test_models.py:5`).
- `pipeline/src/fetchers/youtube_rss.py` — Imports `feedparser` and `httpx` (will fail next in `tests/test_youtube_rss_fetcher.py` once `httpx` is present).
- `pipeline/src/storage/supabase_store.py` — Imports `supabase` (used by `pipeline/src/cli.py` and `.github/workflows/daily-ingestion.yml`).

## Root Cause Hypothesis

Commit `213c5be` (`feat: add youtube ingestion`) pruned `google-genai`, `httpx`, `feedparser`, and `supabase` from `pipeline/pyproject.toml` when introducing the `requests`-based `discover_youtube.py` and `ingest_apify.py` scripts, even though `pipeline/src/` modules and four test suites in `pipeline/tests/` still import those packages. Local test runs masked the regression because `pipeline/.venv` retained the previously installed wheels, while GitHub Actions installs into a clean environment on every push. **Confidence: high** (directly confirmed by GitHub Actions job log `155867392122` and `git log -p -- pipeline/pyproject.toml`).

## Proposed Remediation

**Preferred**: Restore the four removed runtime dependencies to `[project].dependencies` in `pipeline/pyproject.toml` so both the new YouTube/Apify scripts and existing `src/` modules and tests install cleanly from a single package definition:
- `requests>=2.32.0`
- `pydantic>=2.0.0`
- `google-genai>=1.0.0`
- `httpx>=0.27.0`
- `feedparser>=6.0.11`
- `supabase>=2.10.0`

**Alternatives**:
- **Move legacy dependencies to an optional extra (e.g. `dev` / `legacy`)**: Keeps `pip install -e ./pipeline` in `.github/workflows/ingest-youtube.yml` minimal and faster, while `ci-verify.yml` (`pip install -e ".[dev]"`) still passes. Trade-off: `.github/workflows/daily-ingestion.yml` (`pip install -e .`) and any local `python -m src.cli` invocation would break unless updated to install that extra.
- **Retire legacy `src/` fetchers/tests**: Delete superseded `src/` modules and their tests so `pyproject.toml` stays minimal. Trade-off: larger scope and risk of removing shared components (e.g., `src/models.py` is actively tested by `test_models.py` and `daily-ingestion.yml` still exists for manual dispatch).

**Files likely to change**:
- `pipeline/pyproject.toml`

**Tests to add or update**:
- Verify the full test suite (`pytest -v`, 92 tests) in a brand-new isolated virtual environment created solely via `pip install -e ".[dev]"` (no pre-existing `.venv` packages).

## Risks & Considerations

- **CI install time & cache**: Restoring `google-genai` and `supabase` slightly increases cold `pip install` time in `ci-verify.yml` and `ingest-youtube.yml`, though `actions/setup-python` caches pip downloads keyed on `pipeline/pyproject.toml`.
- **Dependency resolution**: Ensure `requests>=2.32.0`, `pydantic>=2.0.0`, `google-genai>=1.0.0`, `httpx>=0.27.0`, `feedparser>=6.0.11`, and `supabase>=2.10.0` resolve without version conflicts on Python 3.12 (both Linux CI and Windows local).
- **Workflow warning (unrelated, informational)**: CI logs also note Node.js 20 deprecation warnings on `actions/checkout@v4` and `actions/setup-python@v5`; these are non-fatal and separate from this failure.

## Open Questions

- None — root cause is confirmed directly from the failing GitHub Actions logs and commit history. (If keeping `ingest-youtube.yml` minimal without `supabase`/`google-genai`/`feedparser`/`httpx` is a strict requirement, confirm whether the optional-extra alternative is preferred over restoring them to `[project].dependencies`.)
