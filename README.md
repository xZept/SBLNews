# SBLNews

**An AI-powered research platform for evidence-based resistance training.**

SBLNews is a research aggregation and literature analysis platform designed to make resistance-training science more accessible. It automatically collects scientific studies, processes research using Google's Gemini AI, generates vector embeddings, and evaluates research through a deterministic evidence-scoring system.

The platform combines AI-powered literature discovery, semantic search, and structured research analysis into a centralized experience for exploring evidence-based resistance-training knowledge.

## Features

- **Automated Research Ingestion** – Fetches resistance-training studies from academic feeds through a scheduled Python pipeline.
- **AI-Powered Research Processing** – Uses Google Gemini to process scientific literature and extract structured research information.
- **Deterministic Evidence Scoring** – Evaluates studies using a rule-based scoring system rather than relying solely on AI-generated assessments.
- **Hybrid Literature Search** – Combines PostgreSQL keyword search and pgvector semantic similarity to retrieve relevant research.
- **AI Literature Search & Q&A** – Provides an AI-assisted research experience with query caching and per-user usage quotas.
- **Research Feed & Study Details** – Browse indexed studies, evidence scores, and structured research information.
- **Training Guidelines & Methodology** – Provides evidence-based resistance-training guidelines and documentation of the scoring methodology.
- **User Authentication & Profiles** – Supports account management, customizable profiles, and file storage.
- **Social Features** – Includes friends, private messaging, and an aura-based social interaction system.
- **Administrative Dashboard** – Provides tools for managing indexed variables and training guidelines.
- **Retro RPG-Inspired Interface** – Features a custom gallery-style interface and distinctive retro gaming-inspired branding.

## Tech Stack

### Frontend
| Technology | Purpose |
|---|---|
| Next.js 15 | React framework |
| React 19 | UI development |
| TypeScript | Type-safe development |
| Tailwind CSS v4 | Styling |
| Radix UI | Accessible UI primitives |
| Lucide React | Icon library |
| Zod | Schema validation |
| Vitest | Testing |

### Backend & Database
| Technology | Purpose |
|---|---|
| Supabase | Backend platform |
| PostgreSQL | Relational database |
| Supabase Auth | Authentication |
| Supabase Storage | File storage |
| Row-Level Security | Database access control |
| pgvector | Vector storage and similarity search |
| Supabase RPCs | Database functions and search operations |

### AI & Data Pipeline
| Technology | Purpose |
|---|---|
| Python 3.12+ | Pipeline runtime |
| Requests | HTTP client for YouTube, Apify, Gemini, Supabase REST, and Discord |
| Pydantic | Schema validation and structured extraction models |
| YouTube Data API v3 | Creator metadata resolution and video discovery |
| Apify Transcript Actors | Two-tier YouTube transcript extraction waterfall |
| Google Gemini API | Structured training advice extraction (`gemini-3.5-flash-lite`) |
| Pytest | Pipeline unit testing |

## Project Structure

```text
SBLNews/
├── web/                    # Next.js frontend application
│   ├── app/                # Application routes and pages
│   ├── components/         # Reusable UI components
│   ├── lib/                # Shared utilities and integrations
│   └── package.json        # Frontend dependencies
│
├── pipeline/               # Python research ingestion pipeline
│   ├── pyproject.toml      # Python dependencies and configuration
│   └── ...                 # Ingestion, processing, and scoring modules
│
├── supabase/
│   └── migrations/         # Database schema and migrations
│
├── specs/                  # Project specifications and documentation
│
└── README.md
```

## Application Pages

| Route | Description |
|---|---|
| `/` | Main research feed |
| `/study` | Individual research study details |
| `/search` | Hybrid literature search and AI-powered research Q&A |
| `/guidelines` | Evidence-based resistance-training guidelines |
| `/methodology` | Documentation of the evidence-scoring methodology |
| `/auth` | User authentication |
| `/profile` | User profiles and account information |
| `/admin` | Administrative tools and indexed variable management |

## Architecture Overview

SBLNews uses a three-part architecture:

**1. Data Ingestion & Processing**

The Python pipeline retrieves scientific literature from academic feeds, processes studies using Gemini, generates vector embeddings, and applies deterministic evidence scoring.

**2. Database & Search**

Supabase provides the PostgreSQL database, authentication, storage, and access control. The pgvector extension enables semantic similarity search, while database RPCs support hybrid retrieval and AI-assisted literature queries.

**3. Web Application**

The Next.js frontend provides the research feed, study details, search interface, guidelines, user profiles, and administrative tools.

## Getting Started

### Prerequisites

- Node.js and npm
- Python 3.12+
- Supabase project
- Google Gemini API key

### 1. Clone the Repository

```bash
git clone https://github.com/xZept/SBLNews.git
cd SBLNews
```

### 2. Set Up the Frontend

```bash
cd web
npm install
```

Configure the required Supabase environment variables in your frontend environment file according to the application's configuration.

Start the development server:

```bash
npm run dev
```

### 3. Set Up the Python Pipeline

From the project root:

```bash
cd pipeline
python -m venv .venv
```

Activate the virtual environment:

**Windows:**
```bash
.venv\Scripts\activate
```

**Linux/macOS:**
```bash
source .venv/bin/activate
```

Install the pipeline and its dependencies (`requests` and `pydantic` only at runtime, plus `pytest` via `[dev]` for unit tests):

```bash
pip install -e ".[dev]"
```

Configure the required API credentials and Supabase connection variables in `pipeline/.env` (or GitHub Actions Secrets for cloud runs).

### 4. Configure Supabase

- Create a Supabase project.
- Configure the required environment variables.
- Apply the database migrations located in `supabase/migrations/`.
- Ensure the required PostgreSQL extensions, including pgvector, are enabled.

### 5. Cloud Ingestion, Smoke Test & Multi-Creator Rollout

The daily YouTube creator ingestion workflow runs via `.github/workflows/ingest-youtube.yml` at `10:00 UTC` (`0 10 * * *`).

#### GitHub Actions Secrets

Configure the following secrets under **Settings → Secrets and variables → Actions**:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `YOUTUBE_API_KEY`
- `APIFY_TOKEN` (or `APIFY_API_TOKEN`)
- `GEMINI_API_KEY`
- `DISCORD_WEBHOOK_URL`

#### 10-Video Smoke Test (`workflow_dispatch`)

Before activating all creators, run a controlled 10-video smoke test on the initial active creator (`hypertrophy-academy`):

1. Open **Actions → YouTube Creator Ingestion** (`ingest-youtube.yml`).
2. Click **Run workflow** with:
   - `mode`: `backfill`
   - `max_videos`: `10`
3. Verify that `discover_youtube.py` queues eligible long-form videos, `ingest_apify.py` extracts transcripts/guidelines, and a summary row is recorded in `public.pipeline_runs` (with Discord telemetry if configured).

#### Step 7 Multi-Creator Rollout

Once the 10-video smoke test succeeds, activate all remaining seeded creators using **either** the CLI flag or the Supabase SQL Editor snippet:

```bash
python pipeline/discover_youtube.py --activate-all --mode backfill
```

Or via SQL in Supabase:

```sql
UPDATE public.creators SET is_active = true, updated_at = now() WHERE is_active = false;
```

## Testing

Frontend tests:

```bash
cd web
npm run test
```

Python pipeline tests:

```bash
cd pipeline
pytest
```

*Note: Available commands depend on the scripts and configuration defined in the respective project files.*

## Design Philosophy

SBLNews is built around three principles:

- **Evidence over assumptions** – Prioritize scientific literature and transparent evaluation criteria.
- **AI-assisted, not AI-dependent** – Use AI to accelerate research processing while retaining deterministic evaluation where consistency matters.
- **Accessible research** – Make resistance-training literature easier to discover, understand, and apply.
