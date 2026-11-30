from datetime import date, datetime, timedelta, timezone
import logging
import httpx

from src.deduplication import normalize_doi, normalize_openalex_id
from src.models import RawLiteratureRecord

logger = logging.getLogger(__name__)

OPENALEX_WORKS_URL = "https://api.openalex.org/works"
MAX_OPENALEX_PAGES = 5


def _reconstruct_abstract(inverted_index: dict[str, list[int]] | None) -> str:
    if not inverted_index:
        return ""
    words: dict[int, str] = {}
    for word, positions in inverted_index.items():
        for pos in positions:
            words[pos] = word
    return " ".join(words[idx] for idx in sorted(words))


def fetch_openalex_records(
    lookback_days: int = 3,
    max_papers: int = 15,
    mailto: str = "sblnews-pipeline@example.com",
    start_date: str | None = None,
    end_date: str | None = None,
    exclude_ids: set[str] | None = None,
    exclude_dois: set[str] | None = None,
) -> list[RawLiteratureRecord]:
    since = start_date or (
        datetime.now(timezone.utc).date() - timedelta(days=lookback_days)
    ).isoformat()
    oa_filter = f"from_publication_date:{since},type:article"
    if end_date:
        oa_filter += f",to_publication_date:{end_date}"

    norm_exclude_ids = {
        o for o in (normalize_openalex_id(x) for x in (exclude_ids or set())) if o
    }
    norm_exclude_dois = {
        d for d in (normalize_doi(x) for x in (exclude_dois or set())) if d
    }
    has_exclusions = bool(norm_exclude_ids or norm_exclude_dois)
    per_page = min(200, max(max_papers * 2, 50)) if has_exclusions else max_papers
    records: list[RawLiteratureRecord] = []

    try:
        with httpx.Client(timeout=20.0) as client:
            for page in range(1, MAX_OPENALEX_PAGES + 1):
                if len(records) >= max_papers:
                    break
                resp = client.get(
                    OPENALEX_WORKS_URL,
                    params={
                        "search": "resistance training hypertrophy strength",
                        "filter": oa_filter,
                        "per-page": per_page,
                        "page": page,
                        "sort": "publication_date:desc",
                        "mailto": mailto,
                    },
                )
                resp.raise_for_status()
                results = resp.json().get("results", [])
                if not results:
                    break

                for work in results:
                    if len(records) >= max_papers:
                        break
                    oa_id = work.get("id")
                    title = (work.get("title") or "").strip()
                    abstract_text = _reconstruct_abstract(
                        work.get("abstract_inverted_index")
                    ).strip()
                    if len(title) < 5 or len(abstract_text) < 20 or not oa_id:
                        continue

                    norm_oa = normalize_openalex_id(oa_id)
                    if norm_oa and norm_oa in norm_exclude_ids:
                        continue

                    doi = work.get("doi")
                    norm_doi = normalize_doi(doi)
                    if norm_doi and norm_doi in norm_exclude_dois:
                        continue

                    pub_date_str = work.get("publication_date")
                    pub_year_raw = work.get("publication_year")
                    fallback_date = (
                        date(int(pub_year_raw), 1, 1)
                        if isinstance(pub_year_raw, int) and 1900 <= pub_year_raw <= 2100
                        else datetime.now(timezone.utc).date()
                    )
                    try:
                        pub_date = (
                            date.fromisoformat(pub_date_str)
                            if pub_date_str
                            else fallback_date
                        )
                    except ValueError:
                        pub_date = fallback_date

                    source_info = (work.get("primary_location") or {}).get("source") or {}
                    journal = (source_info.get("display_name") or "OpenAlex").strip()
                    primary_url = doi or oa_id

                    try:
                        records.append(
                            RawLiteratureRecord(
                                doi=doi,
                                openalex_id=oa_id,
                                title=title,
                                journal=journal,
                                publication_year=pub_date.year,
                                published_at=pub_date,
                                primary_url=primary_url,
                                abstract_text=abstract_text,
                                full_text_content=None,
                                inspection_depth="Abstract-Only",
                            )
                        )
                    except Exception as exc:
                        logger.debug("Skipping invalid OpenAlex record %s: %s", oa_id, exc)

                if len(results) < per_page:
                    break
    except Exception as exc:
        logger.warning("OpenAlex fetcher failed: %s", exc)

    return records
