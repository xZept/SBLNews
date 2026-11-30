from datetime import date
import httpx
import pytest

from src import cli
from src.fetchers import openalex
from src.models import RawLiteratureRecord


def test_openalex_paginates_past_excluded_ids_and_retains_pre_2026(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured_requests: list[httpx.Request] = []
    excluded_ids = {f"https://openalex.org/W{1000 + i}" for i in range(50)}

    def make_work(oa_id: str, pub_date: str | None, pub_year: int) -> dict:
        return {
            "id": oa_id,
            "title": f"Resistance training study {oa_id}",
            "abstract_inverted_index": {
                "Resistance": [0],
                "training": [1],
                "increases": [2],
                "muscle": [3],
                "hypertrophy": [4],
                "in": [5],
                "trained": [6],
                "lifters": [7],
            },
            "doi": f"https://doi.org/10.1000/{oa_id.split('/')[-1]}",
            "publication_date": pub_date,
            "publication_year": pub_year,
            "primary_location": {"source": {"display_name": "Sports Medicine"}},
        }

    def handler(request: httpx.Request) -> httpx.Response:
        captured_requests.append(request)
        page = int(request.url.params.get("page", "1"))
        if page == 1:
            results = [
                make_work(f"https://openalex.org/W{1000 + i}", "2026-10-01", 2026)
                for i in range(50)
            ]
            return httpx.Response(200, json={"results": results}, request=request)
        return httpx.Response(
            200,
            json={
                "results": [
                    make_work("https://openalex.org/W2023", "2023-04-15", 2023),
                ]
            },
            request=request,
        )

    transport = httpx.MockTransport(handler)
    original_client = httpx.Client
    monkeypatch.setattr(
        openalex.httpx,
        "Client",
        lambda *a, **kw: original_client(*a, transport=transport, **kw),
    )

    records = openalex.fetch_openalex_records(
        lookback_days=3650,
        max_papers=5,
        exclude_ids=excluded_ids,
    )

    assert len(records) == 1
    assert records[0].openalex_id == "https://openalex.org/W2023"
    assert records[0].publication_year == 2023
    assert records[0].published_at == date(2023, 4, 15)
    assert len(captured_requests) == 2


def test_run_ingest_skips_rss_and_passes_existing_ids_for_historical_backfill(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "service-key")
    monkeypatch.setenv("GEMINI_API_KEY", "gemini-key")

    rss_called = False
    pubmed_kwargs: dict = {}
    openalex_kwargs: dict = {}
    stored_years: list[int] = []

    class FakeStore:
        def __init__(self, url: str, service_role_key: str) -> None:
            pass

        def fetch_existing_identifiers(self):
            return {"10.1000/existing"}, {"999999"}, {"W999"}

        def fetch_active_guideline_slugs(self):
            return ["weekly-volume", "rir-failure"]

        def upsert_study_and_alerts(self, record, extraction, scoring, embedding):
            stored_years.append(record.publication_year)
            return "study-id-1", 0

    def fake_pubmed(**kwargs):
        pubmed_kwargs.update(kwargs)
        return [
            RawLiteratureRecord(
                pubmed_id="111222",
                title="Historical Resistance Training Trial",
                journal="JSCR",
                publication_year=2022,
                published_at=date(2022, 6, 1),
                primary_url="https://pubmed.ncbi.nlm.nih.gov/111222/",
                abstract_text="A randomized controlled trial of resistance training volume.",
                full_text_content=None,
                inspection_depth="Abstract-Only",
            )
        ]

    def fake_openalex(**kwargs):
        openalex_kwargs.update(kwargs)
        return []

    def fake_rss(**kwargs):
        nonlocal rss_called
        rss_called = True
        return []

    monkeypatch.setattr(cli, "SupabaseStore", FakeStore)
    monkeypatch.setattr(cli, "fetch_pubmed_records", fake_pubmed)
    monkeypatch.setattr(cli, "fetch_openalex_records", fake_openalex)
    monkeypatch.setattr(cli, "fetch_rss_records", fake_rss)
    monkeypatch.setattr(
        cli,
        "extract_study_metadata",
        lambda rec, api_key, active_guideline_slugs=None: type(
            "Ext",
            (),
            {
                "primary_outcome": "Hypertrophy",
                "population": "Trained adults",
                "summary_takeaway": "Higher volume improved hypertrophy. Results were consistent.",
                "study_design": "rct",
                "is_human": True,
                "is_trained_population": True,
                "is_acute_emg_only": False,
                "sample_size_n": 30,
                "duration_weeks": 8.0,
                "limitations": ["Small sample"],
                "matched_guideline_slugs": [],
            },
        )(),
    )
    monkeypatch.setattr(
        cli,
        "compute_deterministic_score",
        lambda ext, depth: type(
            "Score",
            (),
            {
                "quality_score": 80,
                "publication_status": "published",
                "should_create_drift_alert": False,
            },
        )(),
    )
    monkeypatch.setattr(cli, "generate_study_embedding", lambda text, api_key: [0.1, 0.2])

    exit_code = cli.run_ingest(
        lookback_days=3650,
        max_papers=10,
        dry_run=False,
        start_date="2020-01-01",
        end_date="2025-12-31",
    )

    assert exit_code == 0
    assert rss_called is False
    assert pubmed_kwargs["exclude_pmids"] == {"999999"}
    assert pubmed_kwargs["exclude_dois"] == {"10.1000/existing"}
    assert openalex_kwargs["exclude_ids"] == {"W999"}
    assert openalex_kwargs["exclude_dois"] == {"10.1000/existing"}
    assert stored_years == [2022]
