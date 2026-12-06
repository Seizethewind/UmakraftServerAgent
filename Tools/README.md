# Tools

Self-contained registry, public-web search and research tools, and Express endpoints invoked by `LilyAi` and HTTP clients.

## Responsibilities

- Define tool registry and Websearch/Web research contracts (`types.ts`).
- Enforce public HTTP/HTTPS URL checks, DNS IP blocking, manual redirect validation, and byte-bounded fetching (`urlSafety.ts`).
- Decode HTML entities, extract page metadata/headings, strip markup to plain text, and score key sentences (`htmlExtractor.ts`).
- Execute zero-key DuckDuckGo web search with Wikipedia fallback (`searchProviders.ts`).
- Run concurrent multi-source page research with ranked summary points and citations (`webResearch.ts`).
- Register default `web.search` and `web.research` tools (`webTools.ts`) and expose `/api/tools/*` routes including `POST /api/tools/sync` (`httpRouter.ts`).
- Manage registration, upserts, read/write access metadata, listing, and safe execution (`registry.ts`) and public barrel exports (`index.ts`).
