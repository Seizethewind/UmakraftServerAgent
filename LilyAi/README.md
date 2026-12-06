# LilyAi

Modular deterministic router brain and orchestrator coordinating **Discord**, **Telegram**, **Tools**, and **Mcp** without requiring external LLM APIs.

## Subdirectories

- `AgentCore/` — Main deterministic execution loop connecting all subsystems.
- `Context/` — Builds immutable turn snapshots (`role`, `topic`, `memory`, `tasks`, `personality`).
- `Role/` — Role definitions (`owner`, `operator`, `assistant`, `guest`) and capability gating.
- `Topic/` — Deterministic keyword/intent topic classification.
- `Memory/` — Conversation history and named facts with optional JSON persistence.
- `Personality/` — Name, tone, greeting, sign-off, and trait configuration.
- `Prompts/` — Reusable reply templates and system context snapshots.
- `Router/` — Rule matching and capability dispatch (`tool`, `mcp`, `discord`, `telegram`).
- `Task/` — Queued/active/completed/cancelled task tracking with optional JSON persistence.
- `Response/` — Channel-aware reply formatting shaped by personality.

## Root Files

- `types.ts` — Shared channel, message, route, and router contracts.
- `mcpToolRoutes.ts` — Deterministic `/search`, `/research`, `/ask`, `/uma`, `/tool`, and `/mcp-sync` routes plus read/write MCP tool authorization.
- `orchestrator.ts` — `createLilyAiSystem()` composing all 10 subsystems, startup MCP sync, and external channels.
- `httpRouter.ts` — Express endpoints mounted at `/api/lilyai/*`.
- `index.ts` — Public barrel exports.
