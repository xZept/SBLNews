from datetime import date, datetime, timedelta, timezone
import logging
import re
import time
import xml.etree.ElementTree as ET
import httpx

from src.deduplication import normalize_doi, normalize_pubmed_id
from src.models import MIN_FULL_TEXT_CHARS, RawLiteratureRecord

logger = logging.getLogger(__name__)

EUTILS_BASE = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils"
RATE_LIMIT_WITH_API_KEY = 0.11
RATE_LIMIT_WITHOUT_API_KEY = 0.35
MAX_SEARCH_PAGES = 5
PUBMED_QUERY = (
    '("resistance training"[Title/Abstract] OR "strength training"[Title/Abstract] '
    'OR "muscle hypertrophy"[Title/Abstract]) AND (hypertrophy OR strength OR volume OR protein)'
)

MONTH_MAP = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
    "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
}


def _parse_month_text(text: str | None) -> int | None:
    if not text:
        return None
    m_txt = text.strip().lower()[:3]
    if m_txt.isdigit():
        return max(1, min(12, int(m_txt)))
    return MONTH_MAP.get(m_txt)


def _parse_pub_date(article: ET.Element) -> date:
    year_el = article.find(".//JournalIssue/PubDate/Year")
    month_el = article.find(".//JournalIssue/PubDate/Month")
    day_el = article.find(".//JournalIssue/PubDate/Day")
    medline_el = article.find(".//JournalIssue/PubDate/MedlineDate")
    article_year_el = article.find(".//ArticleDate/Year")
    article_month_el = article.find(".//ArticleDate/Month")
    article_day_el = article.find(".//ArticleDate/Day")

    today = datetime.now(timezone.utc).date()
    year: int | None = None
    if year_el is not None and year_el.text:
        try:
            year = int(year_el.text.strip())
        except ValueError:
            year = None

    medline_text = medline_el.text.strip() if medline_el is not None and medline_el.text else ""
    if year is None and medline_text:
        match = re.search(r"\b(19\d\d|20\d\d)\b", medline_text)
        if match:
            year = int(match.group(1))

    if year is None and article_year_el is not None and article_year_el.text:
        try:
            year = int(article_year_el.text.strip())
        except ValueError:
            year = None

    if year is None:
        year = today.year

    month = _parse_month_text(month_el.text if month_el is not None else None)
    if month is None and medline_text:
        m_match = re.search(r"\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b", medline_text.lower())
        if m_match:
            month = MONTH_MAP[m_match.group(1)]
    if month is None and article_month_el is not None:
        month = _parse_month_text(article_month_el.text)
    if month is None:
        month = 1

    day = 1
    chosen_day_el = day_el if (day_el is not None and day_el.text) else article_day_el
    if chosen_day_el is not None and chosen_day_el.text and chosen_day_el.text.strip().isdigit():
        day = max(1, min(28, int(chosen_day_el.text.strip())))

    return date(year, month, day)


def _normalize_api_key(api_key: str | None) -> str | None:
    if isinstance(api_key, str):
        stripped = api_key.strip()
        return stripped if stripped else None
    return None


def _build_eutils_params(
    email: str, api_key: str | None = None, **extra: str | int
) -> dict[str, str | int]:
    params: dict[str, str | int] = {
        **extra,
        "tool": "sbl-news",
        "email": email,
    }
    if api_key:
        params["api_key"] = api_key
    return params


def _sanitize_error_message(exc: Exception, api_key: str | None = None) -> str:
    msg = re.sub(r"(api_key=)[^&\s'\"]+", r"\1[REDACTED]", str(exc))
    if api_key:
        msg = msg.replace(api_key, "[REDACTED]")
    return msg


def _fetch_pmc_full_text(
    client: httpx.Client,
    pmc_id: str,
    email: str,
    api_key: str | None = None,
) -> str | None:
    try:
        resp = client.get(
            f"{EUTILS_BASE}/efetch.fcgi",
            params=_build_eutils_params(
                email=email,
                api_key=api_key,
                db="pmc",
                id=pmc_id,
                retmode="xml",
            ),
        )
        resp.raise_for_status()
        root = ET.fromstring(resp.text)
        body_texts = [
            "".join(body.itertext()).strip() for body in root.findall(".//body")
        ]
        combined = "\n".join(t for t in body_texts if t)
        if len(combined) >= MIN_FULL_TEXT_CHARS:
            return combined
    except Exception as exc:
        logger.debug(
            "PMC full-text fetch failed for %s: %s",
            pmc_id,
            _sanitize_error_message(exc, api_key),
        )
    return None


def fetch_pubmed_records(
    lookback_days: int = 3,
    max_papers: int = 15,
    email: str = "sblnews-pipeline@example.com",
    api_key: str | None = None,
    start_date: str | None = None,
    end_date: str | None = None,
    exclude_pmids: set[str] | None = None,
    exclude_dois: set[str] | None = None,
) -> list[RawLiteratureRecord]:
    since = (
        start_date.replace("-", "/")
        if start_date
        else (datetime.now(timezone.utc).date() - timedelta(days=lookback_days)).strftime(
            "%Y/%m/%d"
        )
    )
    until = (
        end_date.replace("-", "/")
        if end_date
        else datetime.now(timezone.utc).date().strftime("%Y/%m/%d")
    )
    normalized_api_key = _normalize_api_key(api_key)
    rate_limit_delay = (
        RATE_LIMIT_WITH_API_KEY if normalized_api_key else RATE_LIMIT_WITHOUT_API_KEY
    )
    norm_exclude_pmids = {
        p for p in (normalize_pubmed_id(x) for x in (exclude_pmids or set())) if p
    }
    norm_exclude_dois = {
        d for d in (normalize_doi(x) for x in (exclude_dois or set())) if d
    }
    has_exclusions = bool(norm_exclude_pmids or norm_exclude_dois)
    batch_size = min(100, max(max_papers * 2, 50)) if has_exclusions else max_papers
    records: list[RawLiteratureRecord] = []

    try:
        with httpx.Client(timeout=20.0) as client:
            retstart = 0
            for page in range(MAX_SEARCH_PAGES):
                if len(records) >= max_papers:
                    break
                if page > 0:
                    time.sleep(rate_limit_delay)

                esearch_params = _build_eutils_params(
                    email=email,
                    api_key=normalized_api_key,
                    db="pubmed",
                    term=PUBMED_QUERY,
                    retmax=batch_size,
                    retstart=retstart,
                    retmode="json",
                    datetype="pdat",
                    mindate=since,
                    maxdate=until,
                )

                search_resp = client.get(
                    f"{EUTILS_BASE}/esearch.fcgi",
                    params=esearch_params,
                )
                search_resp.raise_for_status()
                esearch_result = search_resp.json().get("esearchresult", {})
                id_list = esearch_result.get("idlist", [])
                if not id_list:
                    break

                candidate_ids = [
                    pid
                    for pid in id_list
                    if normalize_pubmed_id(pid) not in norm_exclude_pmids
                ]
                if candidate_ids:
                    time.sleep(rate_limit_delay)
                    fetch_resp = client.get(
                        f"{EUTILS_BASE}/efetch.fcgi",
                        params=_build_eutils_params(
                            email=email,
                            api_key=normalized_api_key,
                            db="pubmed",
                            id=",".join(candidate_ids),
                            retmode="xml",
                        ),
                    )
                    fetch_resp.raise_for_status()
                    root = ET.fromstring(fetch_resp.text)

                    for article in root.findall(".//PubmedArticle"):
                        if len(records) >= max_papers:
                            break
                        pmid_el = article.find(".//MedlineCitation/PMID")
                        pmid = pmid_el.text.strip() if pmid_el is not None and pmid_el.text else None
                        if not pmid:
                            continue
                        norm_pmid = normalize_pubmed_id(pmid)
                        if norm_pmid and norm_pmid in norm_exclude_pmids:
                            continue

                        title_el = article.find(".//ArticleTitle")
                        title = "".join(title_el.itertext()).strip() if title_el is not None else ""
                        journal_el = article.find(".//Journal/Title")
                        journal = journal_el.text.strip() if journal_el is not None and journal_el.text else "PubMed"

                        abstract_parts = [
                            "".join(ab.itertext()).strip()
                            for ab in article.findall(".//Abstract/AbstractText")
                        ]
                        abstract_text = " ".join(p for p in abstract_parts if p)
                        if len(title) < 5 or len(abstract_text) < 20:
                            continue

                        doi = None
                        pmc_id = None
                        for aid in article.findall(".//PubmedData/ArticleIdList/ArticleId"):
                            id_type = aid.attrib.get("IdType")
                            if id_type == "doi" and aid.text:
                                doi = aid.text.strip()
                            elif id_type == "pmc" and aid.text:
                                pmc_id = aid.text.strip()

                        norm_doi = normalize_doi(doi)
                        if norm_doi and norm_doi in norm_exclude_dois:
                            continue

                        if pmc_id:
                            time.sleep(rate_limit_delay)
                            full_text = _fetch_pmc_full_text(
                                client, pmc_id, email, api_key=normalized_api_key
                            )
                        else:
                            full_text = None
                        inspection_depth = (
                            "Full-Text"
                            if full_text and len(full_text.strip()) >= MIN_FULL_TEXT_CHARS
                            else "Abstract-Only"
                        )
                        pub_date = _parse_pub_date(article)

                        try:
                            records.append(
                                RawLiteratureRecord(
                                    doi=doi,
                                    pubmed_id=pmid,
                                    title=title,
                                    journal=journal,
                                    publication_year=pub_date.year,
                                    published_at=pub_date,
                                    primary_url=f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/",
                                    abstract_text=abstract_text,
                                    full_text_content=full_text,
                                    inspection_depth=inspection_depth,
                                )
                            )
                        except Exception as exc:
                            logger.debug("Skipping invalid PubMed record %s: %s", pmid, exc)

                if len(id_list) < batch_size:
                    break
                retstart += len(id_list)
    except Exception as exc:
        logger.warning(
            "PubMed fetcher failed: %s",
            _sanitize_error_message(exc, normalized_api_key),
        )

    return records
