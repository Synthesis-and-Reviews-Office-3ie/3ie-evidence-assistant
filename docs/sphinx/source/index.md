# 3ie Ask documentation

*Formerly the 3ie Evidence Assistant.*

**RAG-powered research workbench for academic literature**

```{toctree}
:maxdepth: 2
:caption: Getting Started

overview
architecture
quickstart
```

```{toctree}
:maxdepth: 2
:caption: API Reference

api/src
api/api_routes
api/extraction
api/infrastructure
api/evaluation
api/scripts
```

```{toctree}
:maxdepth: 2
:caption: Development

contributing
changelog
```

## Quick Links

- **3ie's three connected apps:** https://3ie.app
- **Status:** paused since 22 December 2026, while it is rebuilt
- **GitHub:** https://github.com/Synthesis-and-Reviews-Office-3ie/3ie-evidence-assistant

## Features

- Multi-tenant RAG with per-project settings
- Hybrid search (dense + sparse) with Cohere embed-v4
- Binary quantization for 32x faster search
- Claim Ledger synthesis with inline citations
- MiniCheck NLI verification
- PDF citation highlighting
- Zotero integration
- Study design classification (22 types)
- **Quantitative Evidence API** - Full treatment effect data (coefficients, SEs, sample sizes)
- **Chatbot Integration** - Inject quantitative context into RAG synthesis

## Indices and tables

* {ref}`genindex`
* {ref}`modindex`
* {ref}`search`
