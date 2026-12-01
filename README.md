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
| Google Gemini API | AI-powered literature processing |
| Google Gen AI SDK | Gemini integration |
| Pydantic | Data validation |
| HTTPX | HTTP requests |
| Feedparser | Academic feed ingestion |
| Supabase Python SDK | Database integration |
| Vector Embeddings | Semantic literature retrieval |
| Pytest | Pipeline testing |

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
git clone https://github.com/YOUR_USERNAME/SBLNews.git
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

Install the project and its dependencies:

```bash
pip install -e .
```

Configure the required API credentials and Supabase connection variables according to the pipeline configuration.

### 4. Configure Supabase

- Create a Supabase project.
- Configure the required environment variables.
- Apply the database migrations located in `supabase/migrations/`.
- Ensure the required PostgreSQL extensions, including pgvector, are enabled.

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

## License

MIT License

Copyright (c) 2026 Allen James Laxamana

Permission is hereby granted, free of charge, to any person obtaining a copy...
