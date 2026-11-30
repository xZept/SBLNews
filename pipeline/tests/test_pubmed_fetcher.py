import logging
import httpx
import pytest

from src.config import PipelineSettings, load_settings
from src.fetchers import pubmed


PUBMED_EFETCH_XML = """<?xml version="1.0" encoding="UTF-8"?>
<PubmedArticleSet>
  <PubmedArticle>
    <MedlineCitation>
      <PMID>12345678</PMID>
      <Article>
        <Journal>
          <JournalIssue>
            <PubDate>
              <Year>2026</Year>
              <Month>Jan</Month>
              <Day>15</Day>
            </PubDate>
          </JournalIssue>
          <Title>Journal of Strength and Conditioning Research</Title>
        </Journal>
        <ArticleTitle>Effects of Resistance Training Volume on Muscle Hypertrophy</ArticleTitle>
        <Abstract>
          <AbstractText>This randomized controlled trial evaluated weekly resistance training volume and hypertrophy outcomes.</AbstractText>
        </Abstract>
      </Article>
    </MedlineCitation>
    <PubmedData>
      <ArticleIdList>
        <ArticleId IdType="doi">10.1519/jsc.0000000000009999</ArticleId>
        <ArticleId IdType="pmc">PMC999999</ArticleId>
      </ArticleIdList>
    </PubmedData>
  </PubmedArticle>
</PubmedArticleSet>
"""

PMC_EFETCH_XML = f"""<?xml version="1.0" encoding="UTF-8"?>
<pmc-articleset>
  <article>
    <body>{"Full text resistance training methods and results. " * 40}</body>
  </article>
</pmc-articleset>
"""


def test_config_treats_empty_ncbi_api_key_as_none(monkeypatch: pytest.MonkeyPatch) -> None:
    assert PipelineSettings(ncbi_api_key="").ncbi_api_key is None
    assert PipelineSettings(ncbi_api_key="   ").ncbi_api_key is None
    assert PipelineSettings(ncbi_api_key="abc-123").ncbi_api_key == "abc-123"

    monkeypatch.setenv("NCBI_API_KEY", "")
    assert load_settings(require_secrets=False).ncbi_api_key is None

    monkeypatch.setenv("NCBI_API_KEY", "env-key-456")
    assert load_settings(require_secrets=False).ncbi_api_key == "env-key-456"


def _make_mock_transport(captured_requests: list[httpx.Request]) -> httpx.MockTransport:
    def handler(request: httpx.Request) -> httpx.Response:
        captured_requests.append(request)
        if request.url.path.endswith("/esearch.fcgi"):
            return httpx.Response(
                200,
                json={"esearchresult": {"idlist": ["12345678"]}},
                request=request,
            )
        if request.url.path.endswith("/efetch.fcgi"):
            db = request.url.params.get("db")
            if db == "pubmed":
                return httpx.Response(200, text=PUBMED_EFETCH_XML, request=request)
            if db == "pmc":
                return httpx.Response(200, text=PMC_EFETCH_XML, request=request)
        return httpx.Response(404, request=request)

    return httpx.MockTransport(handler)


def test_fetch_pubmed_records_with_api_key_appends_param_and_uses_011_delay(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured_requests: list[httpx.Request] = []
    sleep_calls: list[float] = []

    transport = _make_mock_transport(captured_requests)
    original_client = httpx.Client

    def mock_client(*args, **kwargs):
        kwargs["transport"] = transport
        return original_client(*args, **kwargs)

    monkeypatch.setattr(pubmed.httpx, "Client", mock_client)
    monkeypatch.setattr(pubmed.time, "sleep", lambda seconds: sleep_calls.append(seconds))

    records = pubmed.fetch_pubmed_records(
        lookback_days=3,
        max_papers=5,
        email="researcher@example.com",
        api_key="my-ncbi-secret-key",
    )

    assert len(records) == 1
    assert records[0].pubmed_id == "12345678"
    assert records[0].inspection_depth == "Full-Text"
    assert len(captured_requests) == 3

    for req in captured_requests:
        assert req.url.params.get("api_key") == "my-ncbi-secret-key"
        assert req.url.params.get("email") == "researcher@example.com"
        assert req.url.params.get("tool") == "sbl-news"

    assert sleep_calls == [0.11, 0.11]


@pytest.mark.parametrize("api_key", [None, "", "   "])
def test_fetch_pubmed_records_without_api_key_omits_param_and_uses_035_delay(
    monkeypatch: pytest.MonkeyPatch,
    api_key: str | None,
) -> None:
    captured_requests: list[httpx.Request] = []
    sleep_calls: list[float] = []

    transport = _make_mock_transport(captured_requests)
    original_client = httpx.Client

    def mock_client(*args, **kwargs):
        kwargs["transport"] = transport
        return original_client(*args, **kwargs)

    monkeypatch.setattr(pubmed.httpx, "Client", mock_client)
    monkeypatch.setattr(pubmed.time, "sleep", lambda seconds: sleep_calls.append(seconds))

    records = pubmed.fetch_pubmed_records(
        lookback_days=3,
        max_papers=5,
        email="researcher@example.com",
        api_key=api_key,
    )

    assert len(records) == 1
    assert len(captured_requests) == 3

    for req in captured_requests:
        assert "api_key" not in req.url.params
        assert req.url.params.get("email") == "researcher@example.com"
        assert req.url.params.get("tool") == "sbl-news"

    assert sleep_calls == [0.35, 0.35]


def test_fetch_pubmed_records_error_logging_does_not_leak_api_key(
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    secret_key = "super-secret-ncbi-key-999"

    def error_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(500, text="Internal Server Error", request=request)

    transport = httpx.MockTransport(error_handler)
    original_client = httpx.Client

    def mock_client(*args, **kwargs):
        kwargs["transport"] = transport
        return original_client(*args, **kwargs)

    monkeypatch.setattr(pubmed.httpx, "Client", mock_client)

    with caplog.at_level(logging.WARNING, logger="src.fetchers.pubmed"):
        records = pubmed.fetch_pubmed_records(
            email="researcher@example.com",
            api_key=secret_key,
        )

    assert records == []
    assert "PubMed fetcher failed" in caplog.text
    assert secret_key not in caplog.text
    assert "api_key=[REDACTED]" in caplog.text


def test_fetch_pubmed_records_always_sends_mindate_and_maxdate(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured_requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured_requests.append(request)
        if request.url.path.endswith("/esearch.fcgi"):
            return httpx.Response(200, json={"esearchresult": {"idlist": []}}, request=request)
        return httpx.Response(404, request=request)

    transport = httpx.MockTransport(handler)
    original_client = httpx.Client
    monkeypatch.setattr(pubmed.httpx, "Client", lambda *a, **kw: original_client(*a, transport=transport, **kw))

    # Without end_date: maxdate must still be populated
    pubmed.fetch_pubmed_records(lookback_days=3650, max_papers=5)
    assert len(captured_requests) == 1
    assert captured_requests[0].url.params.get("datetype") == "pdat"
    assert captured_requests[0].url.params.get("mindate") is not None
    assert captured_requests[0].url.params.get("maxdate") is not None

    # With explicit start_date and end_date
    captured_requests.clear()
    pubmed.fetch_pubmed_records(
        max_papers=5,
        start_date="2020-01-01",
        end_date="2025-12-31",
    )
    assert len(captured_requests) == 1
    assert captured_requests[0].url.params.get("mindate") == "2020/01/01"
    assert captured_requests[0].url.params.get("maxdate") == "2025/12/31"


def test_parse_pub_date_supports_medlinedate_and_articledate() -> None:
    import xml.etree.ElementTree as ET

    medline_xml = ET.fromstring(
        """<PubmedArticle>
          <MedlineCitation>
            <Article>
              <Journal><JournalIssue><PubDate>
                <MedlineDate>2022 Nov-Dec</MedlineDate>
              </PubDate></JournalIssue></Journal>
            </Article>
          </MedlineCitation>
        </PubmedArticle>"""
    )
    parsed_medline = pubmed._parse_pub_date(medline_xml)
    assert parsed_medline.year == 2022
    assert parsed_medline.month == 11

    article_date_xml = ET.fromstring(
        """<PubmedArticle>
          <MedlineCitation>
            <Article>
              <Journal><JournalIssue><PubDate/></JournalIssue></Journal>
              <ArticleDate><Year>2023</Year><Month>05</Month><Day>10</Day></ArticleDate>
            </Article>
          </MedlineCitation>
        </PubmedArticle>"""
    )
    parsed_article = pubmed._parse_pub_date(article_date_xml)
    assert parsed_article.year == 2023
    assert parsed_article.month == 5
    assert parsed_article.day == 10


def test_fetch_pubmed_records_paginates_past_excluded_pmids(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured_requests: list[httpx.Request] = []
    # Page 1 has 50 excluded IDs (matches batch_size=50), page 2 has 1 new historical ID
    page1_ids = [str(90000000 + i) for i in range(50)]
    old_xml = PUBMED_EFETCH_XML.replace("<PMID>12345678</PMID>", "<PMID>80000001</PMID>").replace(
        "<Year>2026</Year>", "<Year>2021</Year>"
    )

    def handler(request: httpx.Request) -> httpx.Response:
        captured_requests.append(request)
        if request.url.path.endswith("/esearch.fcgi"):
            retstart = int(request.url.params.get("retstart", "0"))
            if retstart == 0:
                return httpx.Response(200, json={"esearchresult": {"idlist": page1_ids}}, request=request)
            return httpx.Response(200, json={"esearchresult": {"idlist": ["80000001"]}}, request=request)
        if request.url.path.endswith("/efetch.fcgi"):
            db = request.url.params.get("db")
            if db == "pubmed":
                assert request.url.params.get("id") == "80000001"
                return httpx.Response(200, text=old_xml, request=request)
            if db == "pmc":
                return httpx.Response(200, text=PMC_EFETCH_XML, request=request)
        return httpx.Response(404, request=request)

    transport = httpx.MockTransport(handler)
    original_client = httpx.Client
    monkeypatch.setattr(pubmed.httpx, "Client", lambda *a, **kw: original_client(*a, transport=transport, **kw))
    monkeypatch.setattr(pubmed.time, "sleep", lambda _s: None)

    records = pubmed.fetch_pubmed_records(
        lookback_days=3650,
        max_papers=5,
        exclude_pmids=set(page1_ids),
    )

    assert len(records) == 1
    assert records[0].pubmed_id == "80000001"
    assert records[0].publication_year == 2021
    esearch_reqs = [r for r in captured_requests if r.url.path.endswith("/esearch.fcgi")]
    assert len(esearch_reqs) == 2
    assert esearch_reqs[0].url.params.get("retstart") == "0"
    assert esearch_reqs[1].url.params.get("retstart") == "50"
