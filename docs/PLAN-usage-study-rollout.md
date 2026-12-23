# Plan: land the PDF reader, then act on the usage study

> **History since 23 December 2026. Do not work from this file.** This prototype is paused, and
> 3ie Ask will open on 3ie Loop's own question answering. Current plans are kept in 3ie's
> internal roadmap.

Scope: everything outstanding from the 11-12 November 2026 sessions. Two workstreams: the in-app PDF reader (built, fixes applied, not committed or pushed), and the chunk-use study's conclusions (analysis only, nothing wired in).

How the app deploys, for reference:
- Frontend: Vercel, from `frontend/` (`frontend/vercel.json`), on push to `main`.
- API: Railway, Docker image from `Dockerfile` (copies `api/` and `src/`), healthcheck `/health`, on push to `main`.
- Answer-quality gate: `.github/workflows/benchmark.yml` runs `python evaluation/gate.py` on pull requests that touch `src/**`, `api/**`, `evaluation/**` or `requirements*.txt` (quick 5 questions about $0.20, full 20 about $1), compared against `evaluation/benchmark/baseline.json`.
- Tests: `pytest` (`testpaths = ["tests"]`), `ruff` and `mypy` configured in `pyproject.toml`.

---

## Status log

- 12 Nov 2026: Phase 0 done. Review fixes committed as `c7deee1` (viewer) and `3aaea00` (study), the plan as `04fd1f7`; `main` pushed. Vercel and Railway deployed and healthy (`/health` 200, all components true). The reader was confirmed working live.
- 12 Nov 2026: slow PDF opening fixed in `1c5c685` by windowing page rendering. This also does Phase 5.
- 12 Nov 2026: Phase 1 implemented in `67fbfd6` (reader relevance by question kind) and confirmed on the full 211-question set. Relevant studies per question rose from 15.2 to 18.3 overall and in every category (implementation 0.7 to 1.6, context 4.2 to 9.3, side effects 3.8 to 6.0, mechanisms 14.4 to 19.2, effects 27.0 to 29.7). Supporting quotes rose 3,194 to 3,863; quotes not verbatim fell 188 (5.9%) to 178 (4.6%); the noise share of quotes rose 7.1% to 8.6%. Full benchmark gate passed (0.567 vs 0.552). The re-run is in `report.md`; the previous run is `runs.baseline.jsonl`.
- 12 Nov 2026: run infrastructure fixed. Non-ASCII characters in console output crashed the Windows cp1252 handler: the reranker log arrow (`b6ccdf0`) flooded output, and the study's failure marker (`762d80c`) aborted a run at 18 of 211. The study now logs ASCII and gathers with `return_exceptions=True` so one failed question cannot stop a batch.
- 12 Nov 2026: Phase 2 re-indexed and measured, and both checks done. Against the filtered index, noise roles fell to 6% of what the reader sees (from 31%) and to 1.2% of quotes (from 8.6%); own findings rose to 63% of quotes; quotes not verbatim fell to 2.6%. Relevant studies per question rose 18.3 to 25.5 but readings rose 43.8 to 52.4, so the jump is confounded by chunk granularity. The full benchmark gate passed on the filtered index (0.566 vs 0.552), and a fixed-budget comparison (3 questions per category, capped to the unfiltered reading count) gave 21.3 vs 16.1 relevant per question, so a 32% gain at equal volume holds. Phase 2 is complete.
- 12 Nov 2026: Phase 3 (quote fidelity) and Phase 4 (secondhand guard) done; see their sections. The role filter is now on by default (`settings.index_role_filter`) and both ingest paths apply it (`src/ingestion/relevance_filter.filter_documents`, used by the admin `/ingest` route and `scripts/ingest_documents.py`), so new ingests stay filtered. Re-index with `scripts/reindex_role_filter.py`.
- 12 Nov 2026: the Sphinx docs job now passes; GitHub Pages was not enabled, so it was enabled (custom domain `sempe.dev` was already configured).
- Unrelated, resolved: the "Deploy Sphinx Docs to GitHub Pages" job failed on every push because GitHub Pages was not enabled (404 from `actions/deploy-pages`). Pages is now enabled and the job passes.

---

## Phase 0. Land the reader, do not let the fixes rot

Status (12 Nov 2026): done. The reader and the seven review fixes are committed (`c7deee1`, `3aaea00`, `04fd1f7`), pushed and deployed, and the live app and a private collection were confirmed working.

Steps:
- [x] Commit the seven review fixes (viewer: highlight-overlap crash, effect split, page-field sync; `page.tsx` and `rags.py` `highlight` flag; `usage_study.py` normalizer + cache; `relevance_labels.py` prompt boundary) as `c7deee1` and `3aaea00`.
- [x] Local checks: pytest (150 passed), ruff on the changed files, eslint, `tsc --noEmit` and `next build`. mypy is not installed in `.venv`, so it was not run.
- [x] Smoke test the viewer in a browser: open a citation, confirm the passage highlights, search a word that appears inside the cited passage, step matches, scroll and confirm the page field tracks, open the new-tab link.
- [x] Push `main` (`04fd1f7`), deploying the API (Railway) and the frontend (Vercel).
- [x] Verify live at the Vercel URL on the graduation project; the reader appears in the chat view.
- [x] Check a private collection while signed in; citations and the blob fetch work.

Rollback: revert the commit and push, Vercel and Railway redeploy the previous build.

Page virtualization (`#5`) was deferred here and later shipped as Phase 5 (windowing, with the cited page always drawn).

---

## Phase 1. Make questions that are not about effects work

This is the study's highest-value fix and needs no re-index. It is a prompt change in `src/agents/study_synthesis.py`.

Problem (with lines): `READER_PROMPT` requires "direction and size" (`:66`) and says a passage that mentions the topic without results is not relevant (`:74`); `ANSWER_PROMPT` counts studies by direction (`:95-101`). Result: 27 relevant studies per effects question, 0.7 per implementation question.

Steps:
- [x] Make the reader type-aware with one prompt rather than a classifier: a per-kind definition of evidence plus a `kind` field, which never closes the door on non-effect evidence.
- [x] Rewrite `READER_PROMPT` with the per-kind definition and the `kind` field, dropping the effect-only relevance rule for non-effect questions and keeping the own-evidence and secondhand rules.
- [x] Adapt `ANSWER_PROMPT`: for non-effect questions, answer in their terms and do not force counts by direction.
- [x] Passage check: not needed. Relevance rose without touching `PASSAGES_PER_STUDY` (see the status log).

Test:
- [x] pytest and the quick gate.
- [x] Full re-run on the same 211 questions (about $11).
- [x] Target met: implementation 0.7 to 1.6 relevant per question, no category fell, overall 15.2 to 18.3.
- [x] Benchmark gate quick and full: passed (0.567 then 0.566 against the 0.552 baseline).

Rollback: one file; revert the prompt change.

---

## Phase 2. Filtered index (drop the noise paragraphs)

Follows the study finding that other studies' findings (11%), background (9%) and boilerplate (11%) are 31% of what the reader sees but 7% of the quotes.

Status (13 Nov 2026): done. The filter is on by default (`settings.index_role_filter`) and both ingest paths apply it (`src/ingestion/relevance_filter.filter_documents`, used by the admin `/ingest` route and `scripts/ingest_documents.py`); the collection was re-indexed (98 documents) with `scripts/reindex_role_filter.py`.

Hook points found: the parser writes the content list to R2 at `rags/{project}/outputs/json/{doc_key}.json` (`src/ingestion/pdf_processor.py`), which is what `units_from_content` reads and what the study labelled. Chunks are written only by `ChunkIndexer.index_nodes`, and its only caller is the admin `/ingest` route (`api/routes/admin/collection.py:271`), which loads markdown from a directory and chunks that. Indexing is therefore a separate operator step, not part of upload.

Decision: filter at the parsed-unit level, before chunking, with labels cached per document so the re-index is deterministic and the model is not re-called.

Steps:
- [x] Add the reusable filter (`relevance_labels.filter_units`) with tests.
- [x] Decide the filter layer: parsed units, before chunking.
- [x] Wire it into `/ingest` behind `settings.index_role_filter`, with a per-document label cache and fail-open on model failure.
- [x] Re-index the collection (98 documents, `scripts/reindex_role_filter.py`) and re-run the study.
- [x] Confirm answer quality on the filtered index with the benchmark gate.
- [x] Isolate the filter from the granularity change (same reading budget) before trusting the relevant-per-question jump.
- [x] Keep: abstract (always), own findings, method, intervention, setting, cost, limitation. Drop: references, boilerplate, background, other studies' findings.
- [x] Never rewrite text: labels are per paragraph and text stays verbatim, so quotes still map to a page for citation and highlighting.
- [x] Store the per-document labels so re-indexing is deterministic and does not re-call the model.
- [x] Fail open: keep text when the model call fails (the prototype returns `unlabelled`).
- [x] Re-index the collection (98 documents; labelling about $2, re-embedding the main cost).

Test:
- [x] Spot-check retrieval for effects and non-effect questions: methods, intervention and setting are still retrieved (the Phase 2 report shows method 14%, intervention 13% and setting 4% of what the reader is shown).
- [x] Re-run the noise share and confirm it falls well below 31% while quotes from kept roles hold (31% to 6% shown; 8.6% to 1.2% of quotes).
- [x] Benchmark gate quick and full.

Rollback: keep the previous index snapshot; re-index from the pre-filter config if quality drops.

---

## Phase 3. Quote fidelity

The study found 188 of 3,194 supporting quotes (6%) are not verbatim in any paragraph; a looser match gives 117 (3.7%). This matters for citations and PDF highlighting.

Status (12 Nov 2026): done. Inspecting the Phase 2 misses showed the reader rewrites its quote: it reflows table rows, joins sentences with an ellipsis, and inserts its own words. `src/extraction/quotes.py` (`verify_quote`) now keeps the quote if it appears in the passages (ignoring whitespace and case), replaces it with the source sentence it matches (requiring half of the quote's opening words, so a rewritten quote cannot be swapped for a different sentence), and drops it otherwise. Applied in `read_groups`, and the reader prompt now demands one contiguous copy with no ellipsis or rewording. Offline over the Phase 2 quotes: 94.7% already verbatim, 3.2% snapped to the source sentence, 2.0% dropped as unverifiable. Tests in `tests/test_quotes.py`.

Steps:
- [x] Inspect a sample: the reader paraphrases and edits.
- [x] Tighten the quote instruction and validate the quote against the passages.
- [x] Re-measure the non-verbatim rate on the 211-question set: fell from 141 (2.6%) to zero; supporting quotes 5,367 to 4,991; cited readings 3,392 to 3,448; relevance held at 25.2 per question.

---

## Phase 4. Secondhand guard (optional, partly subsumed by Phase 2)

103 quotes still came from other-study paragraphs because `cites_other_study` only matches author-year citations.

Status (12 Nov 2026): done. `src/extraction/secondhand.py` now also flags prose attributions ("previous studies find", "the literature shows", "a meta-analysis found") by pairing a subject with a reporting verb in the next few words, so an own result that merely mentions prior work in passing is not caught. Tests in `tests/test_secondhand.py`. Phase 2 also removed other-study paragraphs from the index, so this is belt and braces.

Steps:
- [x] Strengthen `src/extraction/secondhand.py` with prose attributions.

---

## Phase 5. Page windowing (done)

- [x] Window page rendering: only pages near the viewport plus the cited page are drawn, with sized placeholders, so a long PDF opens quickly. Shipped with the reader (`1c5c685`).

---

## Cross-cutting

- Costs: Phase 1 full re-run about $11; Phase 2 labelling about $0.50 plus a re-index; the CI gate about $0.20 (quick) and $1 (full) per run.
- Caveats to carry: paragraph roles come from one model (`claude-haiku-5.5`) with no human agreement check; the 6% non-verbatim figure is definition-dependent (4% to 6%).
- Ordering: Phase 0 first (deploy what is tested). Phase 1 is cheap and independent, so it can go before Phase 2. Phase 2 changes the index, so it needs a re-index and the most testing. Phase 3 can run after Phase 1.
