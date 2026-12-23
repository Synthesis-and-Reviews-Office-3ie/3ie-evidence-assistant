<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js" alt="Next.js 16">
  <img src="https://img.shields.io/badge/FastAPI-0.115+-009688?style=for-the-badge&logo=fastapi" alt="FastAPI">
  <img src="https://img.shields.io/badge/Python-3.12-3776ab?style=for-the-badge&logo=python" alt="Python 3.12">
</p>

<h1 align="center">3ie Ask</h1>

<p align="center">
  <strong>Citation-grounded question answering and effect-size extraction for impact evaluation literature</strong><br>
  <sub>Formerly the <em>3ie Evidence Assistant</em>, and before that <em>DevChat</em>. The code and this repository keep the earlier name, see <a href="docs/RENAME_PLAN.md">docs/RENAME_PLAN.md</a>.</sub>
</p>

<p align="center">
  <a href="https://3ie.app">3ie.app</a> •
  <a href="#status-december-2026">Status</a> •
  <a href="#features">Features</a> •
  <a href="#architecture">Architecture</a> •
  <a href="#quick-start">Quick start</a> •
  <a href="docs/ROADMAP.md">Roadmap</a>
</p>

---

## What it is

3ie Ask is one of three connected apps introduced at [3ie.app](https://3ie.app). 3ie Assay will test AI
tools, 3ie Loop runs a systematic review, and 3ie Ask answers questions from its studies.

It is a multi-tenant retrieval-augmented generation (RAG) platform for researchers and
evidence synthesis teams. Users upload study PDFs into their own projects and ask questions across them. Answers
cite the source passage, and each citation opens the PDF at the right page.

A separate extraction pipeline reads the results tables in each study and pulls out treatment effects
(coefficients, standard errors, p-values, sample sizes), which the API serves to the chat and the Evidence Panel.

---

## Status (December 2026)

| Area | State |
| ---- | ----- |
| Deployment | **Paused since 22 December 2026.** The app is not online while it is rebuilt to share 3ie Loop's login and evidence store |
| RAG answers | Working. Faithfulness 66.5% on a 5-query baseline from January 2026. Target 70%+ |
| Extraction pipeline | 12,366 rows from 1,115 results tables in 86 studies. All 854 values in a hand-typed key from 43 studies are matched, after seven typing errors in the key were corrected against the papers ([details](docs/NORMALISATION.md)) |
| Evaluation | A human-keyed harness from the TVET parser bake-off is being ported. See the TVET Transfer section of the [Roadmap](docs/ROADMAP.md) |
| Models | Defaults are 2024-era (`gpt-4o-mini`, `gpt-4o`, Cohere `rerank-v3.5`). Upgrade plan in [Roadmap: SOTA Upgrade](docs/ROADMAP.md#-sota-upgrade-november-2026) |

> **Honest disclosure:** the extraction reader was developed on the same 43 studies, so its match with the
> hand-typed key is not an independent test. That test is still to be done. There is no systematic prompt
> methodology yet. The roadmap's
> [Critical Gaps](docs/ROADMAP.md#-critical-gaps-must-fix-before-any-other-improvement) section lists what is
> missing and the TVET Transfer section lists how it will be closed.

---

## Features

### Ingestion

- **Docling parsing on Modal (CPU)**: text, tables (as Markdown) and page numbers. Docling replaced MinerU
  in November 2026 after a pilot on this corpus (decimal recall 0.988 against 0.502, see
  `evaluation/results/parser_pilot_2026-11-08.md`). MinerU on a T4 GPU remains available with `--parser mineru`
- **Eight-step table post-processing**: removes empty tables, figures and text fragments misread as tables, merges
  tables split across pages, grafts orphan headers, and repairs captions from the List of Tables
- **Contextual retrieval**: each chunk is prefixed with an LLM-written summary of its place in the document
- **Parent-child chunking**: 256-token chunks for search, 1,024-token parents for context
- **Metadata enrichment** from Crossref and OpenAlex, and **study design classification** (22 designs)
- **Bibliography import** (RIS, BibTeX, CSV) and **Zotero sync**

### Retrieval

- **Hybrid search** in Supabase Postgres: Cohere `embed-v4.0` vectors (1,536 dimensions, pgvector HNSW) plus
  English full-text search, fused with reciprocal rank fusion in one SQL function (`hybrid_search`)
- **Compact vectors**: stored as `halfvec` (half-precision), about 3 KB per chunk
- **Query processing**: multi-query RAG-Fusion with reciprocal rank fusion, query decomposition and step-back
  prompting. HyDE is implemented but **disabled**, because it lowered faithfulness in testing
- **Cohere reranking** (`rerank-v3.5`), MMR diversity filtering and lost-in-the-middle reordering
- **Caching**: embedding cache and a semantic cache for near-identical questions

### Synthesis

- **Claim Ledger**: a two-pass synthesis that extracts claims and binds each one to a source passage
- **Inline citations** in `[Author, Year, p.X]` form, linked to an in-app PDF viewer with highlighting
- **Post-hoc verification** with MiniCheck natural-language inference
- **Per-project settings**: model choice, domain instructions, custom prompts with a ten-version history

### Extraction pipeline

```bash
python -m extraction_pipeline.batch.classify   # classify every table: RESULTS / DESCRIPTIVE / SKIP
python -m extraction_pipeline.batch.extract    # extract values from RESULTS tables
python -m extraction_pipeline.pipeline --study_id 121058356   # one study end to end
```

| Stage | Module | What it does |
| ----- | ------ | ------------ |
| 1. Post-process | `extraction_pipeline/postprocessing/mineru.py` | Removes MinerU artefacts |
| 2. Caption repair | `extraction_pipeline/postprocessing/lot_parser.py` | Repairs captions from the List of Tables |
| 3. Classify | `extraction_pipeline/classification/` | Rules first, then an LLM classifier with few-shot examples |
| 4. Extract | `extraction_pipeline/extraction/` | Handlers for five table layouts, plus prose and figure fallbacks |
| 5. Store | `extraction_pipeline/adapters/supabase_loader.py` | Loads the `extracted_estimates` table in Supabase |

Results are served by ten endpoints under `/extraction/*` ([api/routes/extraction.py](api/routes/extraction.py)).
Full detail is in [extraction_pipeline/README.md](extraction_pipeline/README.md).

### Admin panel

Overview (usage, costs, projections), users and projects, quality (Langfuse experiments and baselines),
documents, processing jobs, and a metadata editor with a PDF viewer.

---

## Architecture

```mermaid
graph LR
    subgraph Frontend["Frontend (Vercel)"]
        A[Next.js 16 app] --> U[Chat and workbench]
        A --> V[Evidence Panel]
    end

    subgraph API["API (Railway)"]
        C[FastAPI] --> X["/extraction endpoints"]
    end

    subgraph Processing["Processing (Modal)"]
        E[Docling on CPU]
    end

    subgraph Extraction["Extraction pipeline"]
        Q[Classify tables] --> S[Extract effects]
    end

    subgraph Storage
        I[(Supabase: Postgres, pgvector, auth)]
        K[(Cloudflare R2: PDFs + parser JSON)]
    end

    subgraph Models
        M[OpenRouter: LLMs]
        O[Cohere: embed + rerank]
    end

    A --> C
    C --> M
    C --> O
    C --> E
    E --> K
    E --> I
    K --> Q
    Q --> M
    S --> I
    X --> I
    V --> X
```

### Tech stack

| Layer | Technology |
| ----- | ---------- |
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS 4, shadcn/ui |
| API | FastAPI, Python 3.12, Pydantic v2 |
| Auth, database and vectors | Supabase Pro (Postgres 17, pgvector 0.8, JWT, row-level security) |
| Embeddings | Cohere `embed-v4.0`, 1,536 dimensions |
| Reranking | Cohere `rerank-v3.5` |
| LLMs | OpenRouter. Defaults `openai/gpt-4o-mini` (fast) and `openai/gpt-4o` (reasoning) |
| PDF processing | Docling 2.141 on Modal (8 CPU, 16 GB). MinerU on a T4 GPU as a fallback |
| Storage | Cloudflare R2 |
| Observability | Langfuse |

---

## Quick start

### Prerequisites

Accounts for Supabase, Modal, OpenRouter, Cohere and Cloudflare R2, plus Python 3.12 and Node 20+.

### API

```bash
git clone https://github.com/lsempe77/3ie-evidence-assistant.git
cd 3ie-evidence-assistant

python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -e .

# Create .env with the keys listed in src/config/settings.py (there is no .env.example yet):
# SUPABASE_URL, SUPABASE_ANON_KEY (publishable key), SUPABASE_SERVICE_ROLE_KEY (secret key),
# SUPABASE_DB_URL (session pooler, for migrations), plus the Cohere, OpenRouter and R2 keys.

python scripts/db_migrate.py     # create or update the database schema

uvicorn api.server:app --reload --port 8000
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

### Modal worker

```bash
python -m modal deploy infrastructure/modal_mineru.py
```

Use `python -m modal`, not the `modal` executable, which exits silently on some Windows set-ups. The Modal
workspace that owns the deployed app is `lsempe77`. Activate that profile before deploying.

### Deploying the frontend on Railway

The frontend runs as a second service, `frontend`, in the Railway project that runs the API.
Nothing in it depends on Vercel. In the service's settings:

| Setting | Value |
| --- | --- |
| Source | This repository, branch `main` |
| Root directory | `/frontend` |
| Watch paths | `/frontend/**`, so API changes do not rebuild the frontend |
| Start command | `npm run start:railway` (binds to `0.0.0.0` and Railway's `PORT`) |
| Health check path | `/` |

Variables on the `frontend` service. The `NEXT_PUBLIC_` values are written into the build, so
set them before the first deploy and redeploy after changing them. Never put a secret in a
`NEXT_PUBLIC_` variable: every visitor's browser receives it.

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | The API's public address |
| `NEXT_PUBLIC_SUPABASE_URL` | The Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | The Supabase anon (public) key |
| `SITE_URL` | **Required.** The frontend's own public address, used for the sign-in redirect (`frontend/src/lib/site-url.ts`). Without it the redirect uses the container's address. Forwarded headers are not trusted for this |

On the API service, set `CORS_ALLOWED_ORIGINS` to the frontend's address, plus
`http://localhost:3000` if you develop against the deployed API. Without it the API accepts
browser requests from any origin and logs a warning at start-up. In Supabase Auth, add the
frontend's address to the site URL and redirect URLs.

The admin pages sign in with the admin password, so `ADMIN_PASSWORD` must be set on the API
service: without it, admin login answers 503. `ADMIN_API_KEY` is for scripts only, and the
frontend no longer reads `NEXT_PUBLIC_ADMIN_API_KEY`. When this ships, delete
`NEXT_PUBLIC_ADMIN_API_KEY` from every frontend host and set a new `ADMIN_API_KEY` on the API,
because earlier builds carried the old value in their JavaScript.

Admin sessions are kept in the API process's memory, so a redeploy or restart signs admins out
and they log in again. Running more than one API replica would need shared session storage.

Frontend checks: `npm run lint`, `npm run build` and `npm run test:unit` (Node 24).

---

## Project structure

```
.
├── api/                    FastAPI app
│   ├── routes/             chat, rags, extraction, zotero, health, admin/
│   └── schemas/            Pydantic models
├── src/                    Core library
│   ├── agents/             query orchestration
│   ├── retrieval/          hybrid retriever, reranker, query processing, HyDE
│   ├── generation/         Claim Ledger, synthesiser, post-hoc verifier, router
│   ├── ingestion/          chunking, contextualiser, embeddings, indexer, metadata
│   ├── extraction/         extraction schemas
│   ├── auth/ database/ config/ utils/
├── extraction_pipeline/    Effect-size extraction
│   ├── core/ parsing/ classification/ extraction/
│   ├── enrichment/ postprocessing/ batch/ adapters/
│   └── pipeline.py         orchestration
├── infrastructure/         Modal app (modal_mineru.py, modal_lib/)
├── frontend/               Next.js app (app/, components/, lib/)
├── supabase/migrations/    SQL migrations
├── evaluation/             evaluation scripts and baselines
├── tests/                  pytest suite
├── scripts/                maintenance utilities
├── tutorials/              learning series (Part 1 written)
└── docs/                   roadmap, evaluation, extraction, Sphinx docs
```

---

## Documentation

| Document | Contents |
| -------- | -------- |
| [SETUP_TRACKER.md](SETUP_TRACKER.md) | Implementation status and configuration |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Priorities, including the TVET Transfer and SOTA Upgrade plans |
| [docs/RENAME_PLAN.md](docs/RENAME_PLAN.md) | Steps for the DevChat → 3ie Evidence Assistant rename |
| [docs/EVALUATION.md](docs/EVALUATION.md) | Citation-quality evaluation framework and baselines |
| [docs/EXTRACTION.md](docs/EXTRACTION.md) | Extraction pipeline reference |
| [docs/MINERU_POSTPROCESSING_PLAN.md](docs/MINERU_POSTPROCESSING_PLAN.md) | The eight post-processing steps |
| [tutorials/README.md](tutorials/README.md) | Learning series. Part 1 (posts 1–10) is written, Parts 2–5 are planned |
| [CHANGELOG.md](CHANGELOG.md) | Version history |

---

## Acknowledgements

Built by [3ie](https://www.3ieimpact.org/), the International Initiative for Impact Evaluation.
