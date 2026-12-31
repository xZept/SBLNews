-- 20261231020000_video_transcript_chunks.sql
-- Milestone M4 (031-transcript-chunk-rag):
-- 1. Verify pgvector >= 0.7.0 (for halfvec(768) + halfvec_cosine_ops HNSW).
-- 2. Create strictly service_role-only public.video_transcript_chunks table
--    with halfvec(768), generated tsvector, HNSW/GIN/btree indexes, and RLS.
-- 3. Create strictly service_role-only SECURITY DEFINER hybrid RRF search RPC
--    public.match_video_transcript_chunks(...) joining published studies.

-- ============================================================================
-- 1. Ensure pgvector >= 0.7.0 (halfvec support)
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS vector;

DO $$
DECLARE
  v_ext_version text;
  v_parts int[];
BEGIN
  SELECT extversion INTO v_ext_version
  FROM pg_extension
  WHERE extname = 'vector';

  IF v_ext_version IS NULL THEN
    RAISE EXCEPTION 'pgvector extension ("vector") is required (>= 0.7.0)';
  END IF;

  v_parts := string_to_array(
    regexp_replace(v_ext_version, '[^0-9.].*$', ''),
    '.'
  )::int[];

  IF COALESCE(v_parts[1], 0) = 0 AND COALESCE(v_parts[2], 0) < 7 THEN
    RAISE EXCEPTION 'pgvector >= 0.7.0 is required for halfvec (found %)', v_ext_version;
  END IF;
END $$;

-- ============================================================================
-- 2. Private Transcript Chunks Table (service_role only)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.video_transcript_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  study_id uuid NOT NULL REFERENCES public.studies(id) ON DELETE CASCADE,
  video_id uuid NOT NULL REFERENCES public.creator_videos(id) ON DELETE CASCADE,
  youtube_video_id text NOT NULL CHECK (youtube_video_id ~ '^[A-Za-z0-9_-]{11}$'),
  chunk_index int NOT NULL CHECK (chunk_index >= 0),
  start_seconds int NOT NULL CHECK (start_seconds >= 0),
  end_seconds int NOT NULL CHECK (end_seconds >= start_seconds),
  chunk_text text NOT NULL CHECK (char_length(btrim(chunk_text)) BETWEEN 20 AND 3000),
  embedding public.halfvec(768) NOT NULL,
  chunk_tsv tsvector GENERATED ALWAYS AS (
    to_tsvector('english', coalesce(chunk_text, ''))
  ) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_video_transcript_chunks_video_chunk UNIQUE (video_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS idx_video_transcript_chunks_study_id
  ON public.video_transcript_chunks (study_id, chunk_index);

CREATE INDEX IF NOT EXISTS idx_video_transcript_chunks_tsv
  ON public.video_transcript_chunks USING GIN (chunk_tsv);

CREATE INDEX IF NOT EXISTS idx_video_transcript_chunks_embedding
  ON public.video_transcript_chunks
  USING hnsw (embedding public.halfvec_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- Strict Privacy: zero anon / authenticated access or client RLS policies
ALTER TABLE public.video_transcript_chunks ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.video_transcript_chunks FROM PUBLIC, anon, authenticated;
GRANT ALL PRIVILEGES ON TABLE public.video_transcript_chunks TO service_role;

-- ============================================================================
-- 3. Private Hybrid FTS + halfvec(768) RRF Chunk Retrieval RPC
-- ============================================================================
CREATE OR REPLACE FUNCTION public.match_video_transcript_chunks(
  query_text text DEFAULT '',
  query_embedding public.halfvec(768) DEFAULT NULL,
  filter_study_ids uuid[] DEFAULT NULL,
  filter_hub public.guideline_hub_type DEFAULT NULL,
  filter_channel_id text DEFAULT NULL,
  filter_trained_only boolean DEFAULT NULL,
  match_limit int DEFAULT 6
)
RETURNS TABLE (
  chunk_id uuid,
  study_id uuid,
  youtube_video_id text,
  chunk_index int,
  start_seconds int,
  end_seconds int,
  chunk_text text,
  hybrid_score float
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  WITH params AS (
    SELECT
      nullif(btrim(coalesce(query_text, '')), '') AS clean_query,
      greatest(1, least(coalesce(match_limit, 6), 12)) AS safe_limit,
      60.0::float AS rrf_k
  ),
  filtered AS (
    SELECT
      c.id AS chunk_id,
      c.study_id,
      c.youtube_video_id,
      c.chunk_index,
      c.start_seconds,
      c.end_seconds,
      c.chunk_text,
      c.chunk_tsv,
      c.embedding,
      s.published_at
    FROM public.video_transcript_chunks c
    JOIN public.studies s ON s.id = c.study_id
    WHERE s.publication_status = 'published'
      AND (filter_study_ids IS NULL OR c.study_id = ANY(filter_study_ids))
      AND (filter_hub IS NULL OR s.primary_hub = filter_hub)
      AND (filter_channel_id IS NULL OR s.channel_id = filter_channel_id)
      AND (filter_trained_only IS NOT TRUE OR s.is_trained_population = true)
  ),
  fts_ranked AS (
    SELECT
      f.chunk_id,
      row_number() OVER (
        ORDER BY ts_rank_cd(f.chunk_tsv, websearch_to_tsquery('english', p.clean_query)) DESC,
                 f.published_at DESC,
                 f.chunk_index ASC
      ) AS fts_rank
    FROM filtered f
    CROSS JOIN params p
    WHERE p.clean_query IS NOT NULL
      AND f.chunk_tsv @@ websearch_to_tsquery('english', p.clean_query)
    LIMIT 60
  ),
  vec_ranked AS (
    SELECT
      f.chunk_id,
      row_number() OVER (
        ORDER BY f.embedding <=> query_embedding ASC,
                 f.published_at DESC,
                 f.chunk_index ASC
      ) AS vec_rank
    FROM filtered f
    WHERE query_embedding IS NOT NULL
    LIMIT 60
  ),
  scored AS (
    SELECT
      f.chunk_id,
      CASE
        WHEN p.clean_query IS NULL AND query_embedding IS NULL THEN
          1.0 / (1.0 + f.chunk_index::float)
        ELSE
          coalesce(1.0 / (p.rrf_k + fr.fts_rank), 0.0) +
          coalesce(1.0 / (p.rrf_k + vr.vec_rank), 0.0)
      END AS hybrid_score
    FROM filtered f
    CROSS JOIN params p
    LEFT JOIN fts_ranked fr ON fr.chunk_id = f.chunk_id
    LEFT JOIN vec_ranked vr ON vr.chunk_id = f.chunk_id
    WHERE
      (p.clean_query IS NULL AND query_embedding IS NULL)
      OR fr.chunk_id IS NOT NULL
      OR vr.chunk_id IS NOT NULL
  )
  SELECT
    f.chunk_id,
    f.study_id,
    f.youtube_video_id,
    f.chunk_index,
    f.start_seconds,
    f.end_seconds,
    f.chunk_text,
    sc.hybrid_score
  FROM scored sc
  JOIN filtered f ON f.chunk_id = sc.chunk_id
  ORDER BY sc.hybrid_score DESC, f.start_seconds ASC, f.chunk_index ASC
  LIMIT (SELECT safe_limit FROM params);
$$;

REVOKE ALL ON FUNCTION public.match_video_transcript_chunks(
  text,
  public.halfvec,
  uuid[],
  public.guideline_hub_type,
  text,
  boolean,
  int
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.match_video_transcript_chunks(
  text,
  public.halfvec,
  uuid[],
  public.guideline_hub_type,
  text,
  boolean,
  int
) TO service_role;
