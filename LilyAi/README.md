# LilyAi

Modular deterministic AI Assistant Runtime and orchestrator coordinating **Discord**, **Telegram**, **Tools**, and **Mcp** with zero required LLM API keys.

## Subdirectories

- `AgentCore/` — Main turn execution loop (`agentCore.ts`), built-in commands (`agentCommands.ts`), conversational turn flow (`agentConversationFlow.ts`), and confirmation/route flow (`agentRouteFlow.ts`).
- `Behavior/` — Missing-input clarification checks (`shouldAsk`) and scoped write-action confirmation staging (`/confirm`, `/cancel`).
- `Context/` — Builds immutable turn snapshots (`role`, `topic`, `personality`, `memory`, `knowledge`, `learning`, `tasks`).
- `Conversation/` — Standalone Conversation Engine (`conversationEngine.ts`), Dialogue State Manager (`dialogueState.ts`), intent/emotion recognizer (`intentRecognizer.ts`), JSON/TS policy (`policy.ts`), prompt builder (`promptBuilder.ts`), and 6-point feedback evaluator (`feedbackEvaluator.ts`).
- `Database/` — Drizzle ORM Neon Postgres persistence, pgvector hybrid search, OpenAI-compatible router /embeddings (`embeddingService.ts`, `vectorMath.ts`), and AES-256-GCM credential encryption.
- `Knowledge/` — Document/notes store with keyword retrieval and optional JSON persistence (`knowledge.json`).
- `Learning/` — User preference, feedback, and conversational evaluation tracker with optional JSON persistence (`learning.json`).
- `Memory/` — Conversation history and named facts with optional JSON persistence (`memory.json`).
- `ModelRouter/` — Pluggable `ModelProvider` router supporting an OpenAI-compatible endpoint (`openAiProvider.ts`) with automatic deterministic conversational fallback.
- `Personality/` — Persistent multi-profile persona manager (`lily`, `researcher`, `operator`) backed by `personality.json`.
- `Prompts/` — Reusable reply templates and system context snapshots.
- `Response/` — Channel-aware reply formatting shaped by active personality profile and learned preferences.
- `Role/` — Role definitions (`owner`, `operator`, `assistant`, `guest`) and capability gating.
- `Router/` — Rule matching and capability dispatch (`tool`, `mcp`, `discord`, `telegram`).
- `Task/` — Queued/active/completed/cancelled task tracking with optional JSON persistence (`tasks.json`).
- `Topic/` — Deterministic keyword/intent topic classification.

## Root Files

- `types.ts` — Shared channel, message, route, and router contracts.
- `capabilityWiring.ts` — System capability registration and Behavior write/confirmation hooks.
- `mcpToolRoutes.ts` — Deterministic `/search`, `/research`, `/ask`, `/uma`, `/tool`, and `/mcp-sync` routes plus read/write MCP tool authorization.
- `orchestrator.ts` — `createLilyAiSystem()` composing all 15 subsystems, startup MCP sync, and external channels.
- `httpStateRoutes.ts` — Express routes for `/memory`, `/tasks`, and `/personality`.
- `httpAssistantRoutes.ts` — Express routes for `/profiles`, `/personality/profile`, `/knowledge`, `/learning`, `/models`, `/behavior`, and `/confirm`.
- `httpConversationRoutes.ts` — Express routes for `/conversation`, `/conversation/policy`, `/conversation/state/:conversationId`, and `/models/active`.
- `httpRouter.ts` — Express endpoints mounted at `/api/lilyai/*`.
- `index.ts` — Public barrel exports.
- `REFERENCE.md` — AI Assistant Framework architecture reference and roadmap.
