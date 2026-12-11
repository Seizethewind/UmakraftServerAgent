# Codebase Map

This document reflects the actual structure, file responsibilities, and dependency boundaries of the repository.

## Architecture Overview

- **Web Server & UI (`Frontend/`)**: Hosts the Express web server entry (`Webserverstart.ts`) with `/api/health`, Vite dev middleware, static production serving, and the React entry shell.
- **Channel Adapters (`Discord/`, `Telegram/`)**: Normalize platform-specific events into `NormalizedMessage` envelopes, forward them to `LilyAiRouter.dispatch()`, and format `RouteResponse` replies.
- **Central Router (`LilyAi/`)**: Owns the core messaging contracts, route resolution, capability dispatch, and system-wide orchestration across channels, tools, and MCP.
- **Capability Providers (`Tools/`, `Mcp/`)**: Self-contained registries for local executable tools and Model Context Protocol server bridges, invoked exclusively through `LilyAi`.

## Dependency Rules

1. `LilyAi/types.ts` is a leaf contract file with zero external or sibling imports.
2. `Tools/` and `Mcp/` are self-contained and never import from `Discord/`, `Telegram/`, or `LilyAi/`.
3. `Discord/` and `Telegram/` depend only on `LilyAi/types.ts`.
4. `LilyAi/orchestrator.ts` composes `LilyAi/*`, `Discord/`, `Telegram/`, `Tools/`, and `Mcp/` together without circular dependencies.
5. `Frontend/Webserverstart.ts` boots `LilyAi` and mounts `/api/discord/*`, `/api/telegram/*`, `/api/tools/*`, `/api/mcp/*`, and `/api/lilyai/*` alongside `/api/health` and Vite/static frontend serving.

## Directory & File Inventory

### Root
- `package.json`: Project metadata, `dev`/`start` scripts launching `Frontend/Webserverstart.ts`, `build:render`, `build:cloudflare`, `deploy:cloudflare`, `deploy:keepalive`, `test`, and `tsx` runtime support.
- `tsconfig.json`: TypeScript compiler settings (`ES2022`, `bundler` resolution, `noEmit: true`).
- `metadata.json`: AI Studio application metadata (`LilyAi Router`).
- `index.html`: HTML shell loading typography and `/Frontend/main.tsx`.
- `vite.config.ts`: Vite + React + Tailwind configuration.
- `drizzle.config.ts`: Drizzle Kit PostgreSQL migration configuration targeting `LilyAi/Database/schema.ts`.
- `Dockerfile` / `.dockerignore`: Optional Node 22 Alpine container build and ignore rules.
- `render.yaml`: Render Blueprint declaring the Node web service (`build:render` / `npm start`), `/api/health` readiness check, and pre-populated active-stack env vars.
- `wrangler.toml`: Unified Cloudflare Worker configuration serving `./dist` SPA assets, proxying `/api/*` and `/v1/*`, and running the `*/5 * * * *` keep-alive cron.
- `wrangler.keepalive.toml`: Standalone Cloudflare Cron Worker configuration if deploying keep-alive separately.
- `public/_headers`: Cache headers for immutable static assets and uncached `/index.html`, `/api/*`, and `/v1/*` routes.
- `.env.example` / `.env.render.example` / `.env.cloudflare.example`: Active-stack environment variable templates ready for bulk dashboard import without typing variable names.
- `DEPLOYMENT.md`: Copy-ready Render and Cloudflare deployment commands.
- `CODEBASE_MAP.md`: This architectural map.

### `functions/api/` & `functions/v1/` (Shared API & Gateway Proxy Handlers)
- `functions/api/[[path]].ts`: Shared `/api/*` and `/v1/*` proxy handler (`proxyApiRequest` + `onRequest`) forwarding requests to `RENDER_BACKEND_URL` with extended `125s` coding timeouts and `Cache-Control: no-store`.
- `functions/v1/[[path]].ts`: Cloudflare Pages Function entry re-exporting `onRequest` from `functions/api/[[path]].ts` for `/v1/*`.
- `functions/api/proxyHelper.ts`: Strict HTTPS/localhost origin validator, `/api/*` + `/v1/*` path guard, timeout resolver, and hop-by-hop header filter for the Cloudflare proxy.

### `workers/` (Cloudflare Edge Gateway & Scheduled Keep-Alive)
- `workers/edgeGateway.ts`: Unified Cloudflare Worker entry serving static assets (`ASSETS`), forwarding `/api/*` and `/v1/*` to Render, and running the 5-minute keep-alive cron.
- `workers/keepalive.ts`: Cloudflare Cron Worker helper pinging `${RENDER_BACKEND_URL}/api/health` every 5 minutes (`scheduled`) and exposing an on-demand JSON health check (`fetch`).

### `Frontend/` (Web Server & React Entry)
- `Frontend/Webserverstart.ts`: Exports `startWebServer()` running Express on port 3000 (`trust proxy`, CORS allowlist, `/v1/*` OpenAI gateway mount, `/api/*` JSON error & 404 guards), hydrating Neon persistence, starting Telegram webhook/polling and Discord Gateway, and serving `/api/*` alongside Vite/static serving.
- `Frontend/deploymentRuntime.ts`: Production CORS middleware, Telegram webhook vs polling mode resolution, and graceful `SIGINT`/`SIGTERM` HTTP/channel shutdown.
- `Frontend/main.tsx`: React root mount entry importing `App.tsx` and `styles.css`.
- `Frontend/App.tsx`: Dark slate **Umakraft Server** workspace shell routing Boot Splash, Launcher Home, Live Monitor, Member Roster, Docs, API Keys, Coding Agent, Memory & Blueprint, Task Roles, WebChat, Configured Systems (`Config`), and `Settings`.
- `Frontend/components/AppIcons.tsx`: Custom SVG glyphs for `WebChat` (cloud with message inside), `Config` (crossed wrenches), `Discord`, `Telegram`, and `UmakraftEmblemIcon`.
- `Frontend/components/BootSplash.tsx`: Brief dark slate startup splash displaying `Umakraft Server` while initial system probes run.
- `Frontend/components/TopGearBar.tsx`: Top-left Gear menu bar listing `Home`, `Live Monitor`, `Member Roster`, `Docs`, `API Keys`, `Coding Agent`, `Memory & Blueprint`, `Task Roles`, `WebChat`, `Config`, and `Settings` (icon + function name) plus live probe refresh.
- `Frontend/components/LauncherHome.tsx`: Huge `Umakraft Server` display title with `WebChat`, `Config`, and `Settings` squircle app-icon tiles plus bottom `LilyAi` trigger opening `LiveMonitorView`.
- `Frontend/components/LiveMonitorView.tsx`: Dedicated dark-slate Live Monitor page displaying real-time working/ready status, token speed, `Lifetime`/`Today`/`Week`/`Month`/`Year` cards, and usage chart.
- `Frontend/components/MonitorSummaryCard.tsx`: Reusable time-window token summary card (`Read by model`, `Written by model`, call count) rendered in `LiveMonitorView`.
- `Frontend/components/MonitorUsageChart.tsx`: Stacked read/written token bar chart with `Day`, `Week`, `Month`, and `Year` timeframe controls.
- `Frontend/components/ConfiguredSystemsView.tsx`: Live `Discord`, `Telegram`, `Umakraft MCP`, `Neon DB`, `Model AI`, and `Inspector` tiles with connection state and selection grid.
- `Frontend/components/ConfiguredSystemDetail.tsx`: Selected integration detail panel with latency, Discord Gateway & Telegram polling toggles, multi-server MCP management (`McpConnectionsPanel`), and embedded `DialogueInspector`.
- `Frontend/components/McpConnectionsPanel.tsx`: UI-only MCP endpoint and key manager (`McpConnectionForm`, `McpServerRow`, Ping, Discover, and Remove).
- `Frontend/components/McpConnectionForm.tsx`: Add/Edit form for MCP server URLs, transports, and masked/encrypted auth inputs.
- `Frontend/components/McpServerRow.tsx`: MCP server list row with unboxed metadata, masked token preview, and expandable capability breakdown.
- `Frontend/components/CodingAgentView.tsx`: Autonomous Coding Agent workspace combining `CodingAgentComposer`, `CodingAgentStepFeed`, and live file snapshot display.
- `Frontend/components/CodingAgentComposer.tsx`: Workspace target selector, `Auto-checkpoint` + `agent/*` branch isolation toggles, prompt composer, and rollback controls.
- `Frontend/components/CodingAgentStepFeed.tsx`: Single-elevation timeline feed displaying checkpoint, branch, tool, verification, and error events.
- `Frontend/components/SettingsView.tsx`: Icon-first Settings view with `Neon DB`, `Backup`, `Search`, and `Health` tiles switching active control panels below.
- `Frontend/components/NeonDbPanel.tsx`: Neon Postgres & `pgvector` status, live embedding test trigger, compact 12-cell store metric grid, and backup export action.
- `Frontend/components/BackupPanel.tsx`: Active persistence driver, Neon sync / session export timestamps, and JSON snapshot export action.
- `Frontend/components/HealthTilePanel.tsx`: Web Server `/api/health` diagnostics, runtime mode, and live probe trigger.
- `Frontend/components/RosterView.tsx`: Dark-slate Member Roster workspace view with search, linked/unlinked filters, add form, and 24-hour manual sync trigger.
- `Frontend/components/RosterSummaryBar.tsx`: Four-card Member Roster summary strip displaying total, linked, unlinked counts, and last sync timestamp.
- `Frontend/components/RosterMemberRow.tsx`: Editable Member Roster table row with inline save/cancel and two-step remove confirmation.
- `Frontend/components/DocsView.tsx`: Dedicated Docs & Knowledge Staging page in the Gear menu managing unverified uploads, live section-by-section AI rewrite queue, and published Knowledge management.
- `Frontend/components/DocsUploadCard.tsx`: Drag-and-drop `.pdf`/`.txt`/`.md` ingestion card validating extension and 15 MB limit client-side before extracting text in memory without retaining binary PDFs.
- `Frontend/components/DocsReviewEditor.tsx`: Dirty-safe Raw vs. AI-rewritten Markdown comparison/editor preserving unsaved edits across background polls.
- `Frontend/components/DocsReviewBanners.tsx`: Progress bar, failed rewrite, partial fallback, and empty-rewritten-text warning banners inside `DocsReviewEditor`.
- `Frontend/components/DocsEditorActions.tsx`: Toolbar actions for re-running AI rewrite, saving drafts, verifying into Knowledge Base, and two-step discard.
- `Frontend/components/DocsPublishedItem.tsx`: Published Knowledge item row with inline title/tags/content editing (`Save & Re-embed`) and two-step delete confirmation.
- `Frontend/components/DocsPublishedList.tsx`: Search-filtered Published Knowledge Base list delegating inline editing and deletion to `DocsPublishedItem`.
- `Frontend/components/ApiKeysView.tsx`: Dedicated API Keys console page displaying the `/v1` Base URL, `RouterFailoverPanel`, active upstream Model Router summary, and filterable keys list.
- `Frontend/components/RouterFailoverPanel.tsx`: Ordered OpenAI router fallback model manager and stall/timeout controls.
- `Frontend/components/RouterHealthStrip.tsx`: Monospace tabular model health, failover count, and stream recovery strip.
- `Frontend/components/ApiKeyCreateBanner.tsx`: Key generation form with scope/Knowledge/tool toggles and one-time raw `lily-...` secret reveal banner.
- `Frontend/components/ApiKeyRow.tsx`: API key row displaying masked prefix, unboxed metadata, tabular request/token stats, and two-step revoke/delete confirmation.
- `Frontend/components/ConversationConsole.tsx`: Two/three-column AI Companion console pairing `CompanionAvatar`, `CompanionVoiceBar`, `CompanionComposer`, WebChat stream, and `CompanionDrawer`.
- `Frontend/components/CompanionAvatar.tsx`: Built-in GPU-animated SVG anime portrait reactive to role, emotion, speaking, thinking, and listening states.
- `Frontend/components/companionPortraitGeometry.ts`: Portrait theme palettes, SVG mouth/brow expression paths, and status label helpers.
- `Frontend/components/CompanionVoiceBar.tsx`: Browser Web Speech synthesis controls (auto-speak toggle, voice selector, rate slider, replay/stop).
- `Frontend/components/CompanionComposer.tsx`: WebChat message input bar with browser push-to-talk microphone dictation button.
- `Frontend/components/CompanionDrawer.tsx`: Tabbed `Memory & Traits` drawer managing rolling summaries, `CompanionFactsTab`, and `CompanionTraitsTab`.
- `Frontend/components/CompanionFactsTab.tsx`: Memory facts search, inline creation/editing, and deletion panel inside `CompanionDrawer`.
- `Frontend/components/CompanionTraitsTab.tsx`: Live personality name, tone, trait tags, and behavior rules editor form.
- `Frontend/components/WebChatRoleBar.tsx`: WebChat header role bar providing the `Auto` task-swap toggle, specialist/custom role buttons, and live role status indicator.
- `Frontend/components/RolesView.tsx`: Dedicated Task Roles configuration view listing built-in (`LilyAi`, `Coder`, `Researcher`, `Operator`) and custom task roles with global auto-swap controls.
- `Frontend/components/TaskRoleEditor.tsx`: Create/edit form for task role metadata, tone, trigger keywords, prioritized tool groups, and behavior rules.
- `Frontend/components/TaskRoleSimulator.tsx`: Interactive prompt routing simulator previewing resolved role, matched signals, and prioritized tool groups.
- `Frontend/components/TurnMessageItem.tsx`: Clean directional user and assistant WebChat message bubbles with unboxed role/auto-swap metadata and optional speak-aloud action.
- `Frontend/components/DialogueInspector.tsx`: Live Dialogue State, six-point turn evaluation, and active model provider panel.
- `Frontend/components/HybridSearchPanel.tsx`: Live router embedding model probe (`Test Embedding`) and interactive semantic (`pgvector`) + full-text (`tsvector`) recall search tester across Knowledge, Memory Facts, and Project Memory.
- `Frontend/components/MemoryBlueprintView.tsx`: Dedicated Memory & Blueprint workspace with workspace selector, category filter tabs (`All`, `Telegram`, `Discord`, `Coding Agent`, `Project`), and tab switch to the Project Blueprint editor.
- `Frontend/components/UnifiedMemoryListPanel.tsx`: Categorized unified memory viewer listing Project & Coding Agent logs, categorized facts, and channel rolling summaries.
- `Frontend/components/UnifiedMemoryComposer.tsx`: Inline composer for logging Project Notes or categorized facts directly from the Memory & Blueprint page.
- `Frontend/components/BlueprintEditorPanel.tsx`: Per-workspace canonical Project Blueprint form with pending proposal approval/dismissal controls.
- `Frontend/hooks/useSystemProbe.ts`: Client hook fetching `/api/health`, `/api/env/probe`, `/api/lilyai/persistence/status`, Telegram polling, Discord Gateway, and MCP sync actions.
- `Frontend/hooks/useLiveMonitor.ts`: Client hook polling `/api/lilyai/monitor/live` every 2 seconds while Live Monitor is active.
- `Frontend/hooks/useMemberRoster.ts`: Client hook fetching `/api/lilyai/roster`, filtering, saving, deleting, and triggering roster syncs.
- `Frontend/hooks/docsApi.ts`: Client fetch wrappers for `/api/lilyai/docs/*` upload, draft save, rewrite trigger, verify, and delete endpoints.
- `Frontend/hooks/useUnverifiedDocs.ts`: Client hook managing unverified docs queue, base64 upload, live rewrite polling, verification, and discard actions.
- `Frontend/hooks/useApiKeys.ts`: Client hook managing `/api/lilyai/keys` listing, creation, revocation, deletion, and search/status filtering.
- `Frontend/hooks/useRouterResilience.ts`: Client hook managing `/api/lilyai/gateway/resilience` fallback chain ordering, threshold saving, and circuit health reset.
- `Frontend/hooks/useMcpConnections.ts`: Client hook managing `/api/mcp/servers` CRUD, Ping, Discover, and removal.
- `Frontend/hooks/useCodingAgent.ts`: Client hook managing `/api/lilyai/coding-agent/*` workspace inspection, live SSE task streams, and checkpoint rollback.
- `Frontend/hooks/useUnifiedMemory.ts`: Client hook managing `/api/lilyai/memory/unified` filtering and `/api/lilyai/projects/*` Blueprint and Project Memory mutations.
- `Frontend/hooks/useCompanionVoice.ts`: Browser Web Speech TTS and SpeechRecognition STT hook for `ConversationConsole`.
- `Frontend/hooks/companionVoiceUtils.ts`: Voice storage keys, voice list deduplication, and speech markup cleaner.
- `Frontend/hooks/useCompanionDrawer.ts`: Client hook managing companion rolling summary, facts CRUD, and live personality trait updates.
- `Frontend/hooks/buildSystemTiles.ts`: Pure mapper converting backend probe and persistence snapshots into Configured System tiles.
- `Frontend/hooks/buildSettingsTiles.ts`: Pure mapper converting persistence, embedding probe, and health snapshots into Settings tiles.
- `Frontend/hooks/useConversationSession.ts`: Client state hook hydrating recent 50 WebChat turns, deriving latest emotion, and managing auto-swap and role pinning.
- `Frontend/hooks/useTaskRoles.ts`: Client state hook managing `/api/lilyai/roles/task*` CRUD, auto-swap toggle, and prompt routing simulation.
- `Frontend/hooks/usePersistenceConsole.ts`: Client state hook polling `/api/lilyai/persistence/*` status, live embedding probe, hybrid search, and snapshot downloads.
- `Frontend/types/system.ts`: Shared TypeScript contracts for app views, environment probes, health snapshots, and configured system tiles.
- `Frontend/types/memory.ts`: Shared frontend TypeScript contracts for categorized Memory, Project Blueprints, proposals, and workspace options.
- `Frontend/types/mcp.ts`: Shared TypeScript contracts for UI MCP Connections forms, masked auth, and server capabilities.
- `Frontend/types/codingAgent.ts`: Shared TypeScript contracts for Coding Agent workspaces, step events, and run results.
- `Frontend/types/roster.ts`: Shared frontend TypeScript contracts for Member Roster entries, stats, and sync reports.
- `Frontend/types/docs.ts`: Shared frontend TypeScript contracts for unverified document drafts, rewrite progress, and published knowledge summaries.
- `Frontend/types/gateway.ts`: Shared frontend TypeScript contracts for platform API keys and gateway upstream provider status.
- `Frontend/types/monitor.ts`: Shared TypeScript contracts for live monitor state, window totals, and usage chart series.
- `Frontend/types/conversation.ts`: Shared frontend TypeScript contracts for conversation traces and model providers.
- `Frontend/types/persistence.ts`: Shared frontend TypeScript contracts for persistence telemetry and hybrid search results.
- `Frontend/styles.css`: Tailwind CSS v4 imports, dark slate base canvas (`#0b1120`), typography theme tokens, and reduced-motion rules.
- `Frontend/README.md`: Domain documentation for `Frontend`.

### `LilyAi/` (Modular Assistant Core, Central Router & Orchestrator)
- `LilyAi/types.ts`: Channel (`discord`, `telegram`, `http`), normalized message, route rule, and router contracts.
- `LilyAi/AgentCore/agentCore.ts`: `createAgentCore()` pipeline coordinating behavior, context, model router, commands, conversation, and memory.
- `LilyAi/AgentCore/agentCommands.ts`: Deterministic handlers for profiles, notes, preferences, feedback, memory, tasks, and help.
- `LilyAi/AgentCore/agentConversationFlow.ts`: `runConversationalTurn()` executing planned dialogue turns and logging quality evaluations.
- `LilyAi/AgentCore/agentRouteFlow.ts`: Scoped `/confirm` / `/cancel` resolution and route/write-confirmation staging.
- `LilyAi/Behavior/behaviorEngine.ts`: `createBehaviorEngine()` missing-parameter prompts and 5-minute scoped write confirmations.
- `LilyAi/Context/contextBuilder.ts`: `buildTurnContext()` assembling turn snapshots with Knowledge and Learning preferences.
- `LilyAi/Conversation/types.ts`: Contracts for intents, speech acts, emotions, dialogue phases, styles, policy, and quality evaluations.
- `LilyAi/Conversation/policy.ts`: `createConversationPolicyStore()` typed JSON/TypeScript policy and 5 dynamic styles (`casual`, `technical`, `companion`, `professional`, `creative`).
- `LilyAi/Conversation/intentRecognizer.ts`: `analyzeConversationInput()` classifying user intent, emotion, speech act, topic, and style recommendation.
- `LilyAi/Conversation/dialogueState.ts`: `createDialogueStateManager()` tracking per-conversation topic continuity, phases, and follow-ups.
- `LilyAi/Conversation/promptBuilder.ts`: `buildConversationPlan()` creating structured LLM briefs and natural deterministic fallbacks.
- `LilyAi/Conversation/feedbackEvaluator.ts`: `evaluateConversationTurn()` running six-point conversational quality checks.
- `LilyAi/Conversation/conversationEngine.ts`: `createConversationEngine()` standalone dialogue management coordinator.
- `LilyAi/Conversation/index.ts`: Public barrel exports for `LilyAi/Conversation`.
- `LilyAi/Database/schema.ts`: Drizzle ORM PostgreSQL schema with `pgvector(1536)` columns and category/project metadata across persisted LilyAi and MCP tables.
- `LilyAi/Database/projectSchema.ts`: Drizzle ORM schema for `project_blueprints` and `project_memory_entries` (`pgvector(1536)`).
- `LilyAi/Database/neonClient.ts`: `@neondatabase/serverless` HTTP client and idempotent schema/`pgvector`/GIN index bootstrapper.
- `LilyAi/Database/secretCipher.ts`: AES-256-GCM encryption/decryption helper for MCP server auth payloads at rest.
- `LilyAi/Database/embeddingService.ts`: OpenAI-compatible router `/embeddings` provider and live `probeEmbeddingStatus()` diagnostic (with optional Gemini fallback) feeding semantic vector recall.
- `LilyAi/Database/vectorMath.ts`: 1536-dimension vector fitting, L2 normalization, and pgvector literal serialization helpers.
- `LilyAi/Database/neonMemoryRepo.ts`: Neon repository for unbounded `memory_turns` and categorized `memory_facts`.
- `LilyAi/Database/neonMemorySearch.ts`: Hybrid `pgvector` + `tsvector` fact search filtered by category, workspace `projectId`, and operator/sender visibility.
- `LilyAi/Database/neonProjectMemoryRepo.ts`: Neon repository and DDL for `project_blueprints`, `project_memory_entries`, and hybrid project memory search.
- `LilyAi/Database/neonKnowledgeRepo.ts`: Neon repository for `knowledge_entries` and hybrid `pgvector` + `tsvector` RAG search.
- `LilyAi/Database/neonLearningRepo.ts`: Neon repository for preferences, feedback, and unbounded conversation evaluations.
- `LilyAi/Database/neonConfigRepos.ts`: Neon repositories for dialogue states, tasks, personality profiles, system settings, and encrypted MCP servers.
- `LilyAi/Database/neonHydration.ts`: Bulk Neon table counter and startup state loader.
- `LilyAi/Database/persistenceGateway.ts`: `PersistenceTracker` coordinating Neon connection, fallback mode, status counts, hybrid search, and snapshot generation.
- `LilyAi/Database/lilyHydrationWire.ts`: Store mutation hooks and startup hydration wiring (`hydrateLilyFromNeon()`).
- `LilyAi/Database/snapshotReaders.ts`: Local fallback count, search, and snapshot reader builder.
- `LilyAi/Database/hybridRecall.ts`: `buildAgentHybridRecall()` injecting Neon hybrid RAG into `AgentCore`.
- `LilyAi/Database/usageAnalytics.ts`: Time-window (`Lifetime`, `Today`, `Week`, `Month`, `Year`) and bucketed chart aggregator plus JSON/memory `UsageLogStore`.
- `LilyAi/Database/neonUsageRepo.ts`: Neon repository persisting and loading `model_usage_logs`.
- `LilyAi/Database/neonRosterRepo.ts`: Neon repository and DDL for `member_roster` anchored by `discord_user_id` and `trainer_id`.
- `LilyAi/Database/neonSummaryRepo.ts`: Neon repository and DDL for `memory_summaries` storing rolling condensed conversation summaries.
- `LilyAi/Database/neonUnverifiedDocsRepo.ts`: Neon repository and DDL for `unverified_docs` staging extracted raw and AI-rewritten document text.
- `LilyAi/Database/neonApiKeysRepo.ts`: Neon repository and DDL for `platform_api_keys` storing hashed gateway secrets, scopes, and atomic token usage counters.
- `LilyAi/Database/neonDedupe.ts`: Cross-instance inbound message/update deduplicator backed by bounded memory and Neon `inbound_dedupe`.
- `LilyAi/Database/index.ts`: Public barrel exports for `LilyAi/Database`.
- `LilyAi/Gateway/types.ts`: Contracts for platform API keys, permission scopes, and gateway execution options.
- `LilyAi/Gateway/resilienceTypes.ts`: Contracts for ordered router failover config, model circuit health, and coding task sessions.
- `LilyAi/Gateway/resilienceStore.ts`: Persisted `RouterResilienceConfig` (`LLM_FALLBACK_MODELS` + Neon/JSON) and circuit-breaker health tracker.
- `LilyAi/Gateway/taskSessionStore.ts`: Bounded per-task session store (`coding-sessions.json`) tracking repo maps, modified files, and notes.
- `LilyAi/Gateway/gatewayRuntime.ts`: Unified `createGatewayRuntime()` composing API keys, router resilience, and task session stores.
- `LilyAi/Gateway/apiKeyStore.ts`: SHA-256 key issuer, constant-time `Bearer` verifier, `api-keys.json` fallback store, and per-key usage tracker.
- `LilyAi/Gateway/openAiTypes.ts`: OpenAI `/v1/chat/completions` request, upstream adapter, and `UpstreamGatewayError` contracts.
- `LilyAi/Gateway/openAiMessageMapper.ts`: Normalizes incoming OpenAI `system`/`developer`/`user`/`assistant`/`tool` turns while preserving caller system prompts verbatim.
- `LilyAi/Gateway/openAiStreamParser.ts`: Parses upstream OpenAI SSE chunks with per-chunk idle stall watchdog and tolerant tool-call argument assembly.
- `LilyAi/Gateway/openAiUpstream.ts`: Direct OpenAI-compatible HTTP transport supporting true SSE streaming, `Retry-After` parsing, timeout/stall abort linking, and error classification.
- `LilyAi/Gateway/geminiUpstream.ts`: `@google/genai` streaming (`generateContentStream`) and non-streaming upstream transport for the coding gateway.
- `LilyAi/Gateway/upstreamAdapter.ts`: Dispatches gateway calls to active OpenAI, Gemini, or custom external providers and resolves router-only failover targets.
- `LilyAi/Gateway/streamFailover.ts`: Executes ordered router fallback retries, jittered `429` waits, `finish_reason: "length"` hops, and seamless partial-output checkpoint continuation.
- `LilyAi/Gateway/contextBudgeter.ts`: Injects task-scoped repo maps and prunes stale verbose tool outputs when prompts approach context limits.
- `LilyAi/Gateway/codingErrorClassifier.ts`: Repairs malformed tool JSON, breaks duplicate tool loops, caches idempotent tool IDs, and injects patch/test self-heal rules.
- `LilyAi/Gateway/knowledgeContext.ts`: Retrieves hybrid/local verified Knowledge Base excerpts (~1,200 chars per match) to append cleanly to caller prompts.
- `LilyAi/Gateway/toolBridge.ts`: Merges client-declared coding tools with scope-gated (`read` vs `read_write`) server MCP and web tools.
- `LilyAi/Gateway/sseFormatter.ts`: OpenAI `chat.completion` JSON and `chat.completion.chunk` SSE response formatters.
- `LilyAi/Gateway/codingExecutor.ts`: Executes `/v1/chat/completions` coding turns with context budgeting, tool guards, router failover, and gateway telemetry.
- `LilyAi/Gateway/httpResilienceRoutes.ts`: Express routes under `/api/lilyai/gateway/resilience` for failover config updates and circuit cooldown reset.
- `LilyAi/Gateway/httpKeyRoutes.ts`: Express routes under `/api/lilyai/keys` for creating, listing, revoking, and deleting gateway keys.
- `LilyAi/Gateway/httpOpenAiRoutes.ts`: Bearer-authenticated Express router exposing `/v1/models` and `/v1/chat/completions` with `X-Coding-Task-Id` task session support.
- `LilyAi/Gateway/index.ts`: Public barrel exports for `LilyAi/Gateway`.
- `LilyAi/CodingAgent/types.ts`: Contracts for autonomous coding workspaces, inspections, step stream events, and results.
- `LilyAi/CodingAgent/payloadHelpers.ts`: MCP output extraction, checkpoint/branch parsers, and schema property pickers.
- `LilyAi/CodingAgent/sandboxGuard.ts`: Deterministic pre-edit auto-checkpoint, `agent/*` Git branch isolation, main-branch commit blocker, rollback, and handoff helper.
- `LilyAi/CodingAgent/projectMemorySync.ts`: Injects per-workspace Project Blueprint + Coding Agent memory into Coding Agent prompts and auto-logs runs with proposal queuing.
- `LilyAi/CodingAgent/agentLoop.ts`: Autonomous coding agent multi-round tool loop backed by `dispatchWithRouterFailover` and error self-healing.
- `LilyAi/CodingAgent/index.ts`: Public barrel exports for `LilyAi/CodingAgent`.
- `LilyAi/httpCodingAgentRoutes.ts`: Express routes under `/api/lilyai/coding-agent/*` for workspace listing, inspect, streaming run, and rollback.
- `LilyAi/Docs/types.ts`: Contracts for unverified documents, source types, rewrite status, and chunk progress.
- `LilyAi/Docs/docExtractor.ts`: In-memory `.pdf` (via `unpdf`), `.txt`, and `.md` text extractor and normalizer discarding binary PDF bytes immediately.
- `LilyAi/Docs/docChunker.ts`: Paragraph- and boundary-aware text chunker splitting long documents into bounded sections.
- `LilyAi/Docs/docRewriteHelpers.ts`: Technical knowledge editor system prompt, Markdown-safe deterministic section cleaner, and `TurnContext` builder for document rewriting.
- `LilyAi/Docs/docRewriter.ts`: Single-flight sequential section-by-section AI Markdown rewriter using active `ModelRouter` with explicit system override, `45s` timeout, and fallback/failure tracking.
- `LilyAi/Docs/unverifiedDocsStore.ts`: Staging store managing UUID unverified drafts, boot/hydration interrupted-rewrite recovery, live rewrite progress, Neon hooks, and `unverified-docs.json` fallback.
- `LilyAi/Docs/index.ts`: Public barrel exports for `LilyAi/Docs`.
- `LilyAi/Knowledge/knowledgeStore.ts`: `createKnowledgeStore()` document notes store with keyword search, Neon hooks, and JSON fallback.
- `LilyAi/Learning/learningStore.ts`: `createLearningStore()` user preferences, feedback log, and conversation evaluations with optional JSON persistence.
- `LilyAi/Memory/jsonPersistence.ts`: Path-confined JSON persistence helper shared across Memory, Task, Personality, Knowledge, Learning, and Conversation.
- `LilyAi/Memory/memoryTypes.ts`: Categorized memory (`telegram`, `discord`, `coding_agent`, `webchat`, `project`), visibility scopes, `ProjectBlueprint` contracts, and secret scrubbing.
- `LilyAi/Memory/projectBlueprintStore.ts`: `createProjectBlueprintStore()` persisting per-workspace Project Blueprints, confirmation-gated proposals, and Project Memory entries.
- `LilyAi/Memory/memoryStore.ts`: `createMemoryStore()` managing conversation turns and categorized, sender-isolated facts.
- `LilyAi/Memory/rollingSummary.ts`: `createRollingSummaryStore()` and `summarizeOverflowTurns()` condensing turns older than the latest 6 verbatim turns via active LLM or deterministic fallback.
- `LilyAi/Memory/index.ts`: Public barrel exports for `LilyAi/Memory`.
- `LilyAi/ModelRouter/toolTypes.ts`: Contracts for LLM tool schemas, tool calls, and tool-loop messages.
- `LilyAi/ModelRouter/modelRouter.ts`: `createModelRouter()` pluggable provider slot defaulting to `deterministic`.
- `LilyAi/ModelRouter/openAiProvider.ts`: `createOpenAiCompatibleProvider()` server-side OpenAI-compatible HTTP provider with multi-turn and function-calling tool support.
- `LilyAi/Personality/profiles.ts`: Built-in `lily`, `coder`, `researcher`, and `operator` specialist definitions, `toolGroups`, and `triggerKeywords`.
- `LilyAi/Personality/personalityTypes.ts`: Shared `PersonalityManager` interfaces, `TaskRoleMetaEntry`, and normalization helpers.
- `LilyAi/Personality/personalityStore.ts`: `createPersonalityManager()` persisting active profile, `autoSwapEnabled`, and custom task roles.
- `LilyAi/Personality/taskRoleResolver.ts`: `resolveTaskRoleForTurn()` per-message role router, casual chat auto-revert, and `filterAndOrderToolsByGroups()` tool focus sorter.
- `LilyAi/Prompts/promptTemplates.ts`: Deterministic greeting, help, fallback, and system snapshot templates.
- `LilyAi/Response/responseComposer.ts`: `composeResponse()` shaping replies by active profile, learned preferences, and channel limits.
- `LilyAi/Role/roleStore.ts`: `createRoleManager()` resolving sender roles and gating capability access.
- `LilyAi/Roster/types.ts`: Contracts for Member Roster entries, link sources, and 24-hour sync reports.
- `LilyAi/Roster/rosterStore.ts`: Persistent Member Roster store anchoring immutable `discordUserId` and unique `trainerId` with JSON fallback.
- `LilyAi/Roster/mcpTrainerLookup.ts`: Umamusume MCP `uma_trainer_profile` IGN resolver and `memberlist` text formatter.
- `LilyAi/Roster/discordRosterRefresh.ts`: Discord guild member refresh helper with graceful Server Members Intent fallback.
- `LilyAi/Roster/rosterSyncScheduler.ts`: 24-hour auto-sync scheduler orchestrating Discord username and MCP trainer IGN refreshes.
- `LilyAi/Roster/rosterCommands.ts`: Deterministic `/link`, `memberlist`, `/roster`, and `/roster-sync` handlers.
- `LilyAi/Roster/rosterTools.ts`: Agentic roster tools (`roster_list`, `roster_lookup`, `roster_link_self`, `roster_upsert`, `roster_unlink`, `roster_sync_now`).
- `LilyAi/Roster/index.ts`: Public barrel exports for `LilyAi/Roster`.
- `LilyAi/Router/router.ts`: `createRouter()` rule matching and capability dispatch engine.
- `LilyAi/Task/taskStore.ts`: `createTaskManager()` managing queued, active, completed, and cancelled tasks.
- `LilyAi/Topic/topicClassifier.ts`: `createTopicClassifier()` classifying messages into domain topics.
- `LilyAi/capabilityWiring.ts`: System capability handlers (`tool`, `mcp`, `discord`, `telegram`) and Behavior write/confirm hooks.
- `LilyAi/httpStateRoutes.ts`: Express routes for `/memory`, `/tasks`, and `/personality`.
- `LilyAi/httpSummaryRoutes.ts`: Express routes for `/memory/summary` (`GET`, `POST`, `DELETE`) managing rolling conversation memory summaries.
- `LilyAi/httpProjectMemoryRoutes.ts`: Express routes for `/memory/unified`, `/projects/blueprints`, `/projects/blueprints/:projectId/proposal`, and `/projects/memory`.
- `LilyAi/httpAssistantRoutes.ts`: Express routes for `/profiles`, `/personality/profile`, `/knowledge` (`GET`, `POST`, `PATCH`, `DELETE` synced to Neon), `/learning`, `/models`, `/behavior`, and `/confirm`.
- `LilyAi/httpConversationRoutes.ts`: Express routes for `/conversation`, `/conversation/policy`, `/conversation/state/:conversationId`, and `/models/active`.
- `LilyAi/httpPersistenceRoutes.ts`: Express routes for `/monitor/live`, `/persistence/status`, `/persistence/probe-embedding`, `/persistence/search`, `/persistence/turns`, `/persistence/evaluations`, and `/persistence/snapshot`.
- `LilyAi/httpRosterRoutes.ts`: Express routes for `/roster`, `/roster/:discordUserId`, and `/roster/sync`.
- `LilyAi/httpDocsRoutes.ts`: Express routes for `/docs/upload`, `/docs/unverified` (`?view=queue` summary & `:id` detail), `/rewrite`, and atomic `/verify` (`409` rewriting guards).
- `LilyAi/httpRoleRoutes.ts`: Express routes under `/api/lilyai/roles/task*` for listing roles, toggling auto-swap, custom role CRUD, and routing simulation.
- `LilyAi/httpRouter.ts`: `createLilyAiExpressRouter()` exposing `/api/lilyai/*` endpoints.
- `LilyAi/mcpToolRoutes.ts`: Registers `/search`, `/research`, `/ask`, `/uma`, `/tool`, `/mcp-sync` routes and read/write MCP tool role gating.
- `LilyAi/projectToolWiring.ts`: Registers role-gated read tools (`project_blueprint_read`, `project_memory_recall`, `coding_history_read`, `memory_search_unified`) for owners, operators, and `/v1` read keys.
- `LilyAi/agentToolWiring.ts`: Registers schema-typed memory, knowledge, task, Discord, Telegram, and MCP listing tools and prepares role-filtered LLM tool declarations.
- `LilyAi/orchestrator.ts`: `createLilyAiSystem()` wiring all LilyAi subsystems, Neon persistence, auto MCP sync, and `Discord`, `Telegram`, `Tools`, and `Mcp`.
- `LilyAi/index.ts`: Public barrel exports for `LilyAi`.
- `LilyAi/README.md`: Domain documentation for `LilyAi`.
- `LilyAi/REFERENCE.md`: AI Assistant Framework architecture reference mapping blueprint pillars to current and planned modules.

### `Discord/` (Discord Adapter & Full REST API v10)
- `Discord/types.ts`: Discord configuration, inbound/outbound payload, and adapter contracts.
- `Discord/adapter.ts`: `createDiscordAdapter()` normalizing events, formatting replies, and sending outbound messages.
- `Discord/restTypes.ts`: Shared REST v10 transport, error, and config status contracts.
- `Discord/restClient.ts`: Native `fetch` REST client, `assertSnowflake()`, `DiscordApiError`, and rate-limit retry handling.
- `Discord/channelsApi.ts`: Channel, thread, typing, and permission overwrite request methods.
- `Discord/messagesApi.ts`: Message, reply, bulk-delete, pin, and reaction request methods.
- `Discord/commandsApi.ts`: Global/guild slash command CRUD and interaction callback/followup methods.
- `Discord/guildsApi.ts`: Guild, guild channel, member, and role request methods.
- `Discord/webhooksModApi.ts`: Webhook CRUD/execution, bans, kicks, timeouts, and audit log request methods.
- `Discord/api.ts`: `createDiscordApi()` unifying all five Discord resource clients.
- `Discord/httpHelpers.ts`: Express error-handling wrapper and query/body/reason validators.
- `Discord/routesChannels.ts`: Express routes for `/health`, channels, threads, and permissions.
- `Discord/routesMessages.ts`: Express routes for messages, pins, and reactions.
- `Discord/routesCommands.ts`: Express routes for slash commands and interaction callbacks.
- `Discord/routesGuildsMod.ts`: Express routes for guilds, members, roles, webhooks, and moderation.
- `Discord/gatewayHelpers.ts`: Discord Gateway v10 payload contracts and DM/mention/`!lily` inbound filter.
- `Discord/gateway.ts`: Native Node WebSocket Discord Gateway v10 listener with heartbeat, resume, and privileged-intent fallback.
- `Discord/routesGateway.ts`: Express routes for `/gateway/start`, `/gateway/stop`, and `/gateway/status`.
- `Discord/httpRouter.ts`: `createDiscordExpressRouter()` mounting all `/api/discord/*` REST and Gateway routes.
- `Discord/lilyAiCapability.ts`: `createDiscordCapabilityHandler()` mapping `LilyAi` invocations to `DiscordApi`.
- `Discord/index.ts`: Public barrel exports for `Discord`.
- `Discord/README.md`: Domain documentation for `Discord`.

### `Tests/` (Automated Verification Suite)
- `Tests/routerEmbeddings.test.ts`: Unit tests for router `/embeddings` resolution, 1536-dimension normalization, 400 retry logic, and `probeEmbeddingStatus()`.
- `Tests/discordGateway.test.ts`: Unit tests for Discord Gateway inbound DM, mention, prefix, and loop suppression.
- `Tests/lilyAiRuntime.test.ts`: Integration tests for LilyAi command routing, dialogue turns, role switching, and persistence snapshots.
- `Tests/memberAndTools.test.ts`: Integration tests for per-member memory isolation, speaker recognition, and agentic MCP read/write tool calling.
- `Tests/deployment.test.ts`: Unit tests for Cloudflare `/api/*` proxy, 5-minute keep-alive worker, Render Node config, CORS allowlists, Telegram webhook/polling mode, and bulk env templates.
- `Tests/liveMonitor.test.ts`: Unit tests for `aggregateUsageRows()` time-window aggregation and `ModelRouter` token/latency telemetry.
- `Tests/memberRoster.test.ts`: Unit and integration tests for Member Roster persistence, `/link`, `memberlist`, and speaker prompt cards.
- `Tests/rosterSyncAndApi.test.ts`: Integration tests for 24-hour Discord/MCP roster sync, 403 intent fallback, and REST CRUD endpoints.
- `Tests/companionMemory.test.ts`: Unit and HTTP integration tests for rolling memory summaries, prompt injection, and live personality trait editing.
- `Tests/docsPipeline.test.ts`: Unit and HTTP integration tests for in-memory PDF/text extraction, section-by-section AI rewrite, verification into Knowledge Base, and draft discard.
- `Tests/docsHardening.test.ts`: Regression tests for `!`/`?` chunk boundaries, validation guards, single-flight LLM rewrite overrides/failures, stale rewrite recovery, `409`/`413` HTTP protections, Knowledge `PATCH`/`DELETE`, and `1200`-char prompt recall.
- `Tests/codingGateway.test.ts`: Unit and HTTP integration tests for API key hashing, `/v1/models`, `/v1/chat/completions` caller prompt preservation, Knowledge injection, scoped MCP/client tool routing, SSE streaming, `502` error propagation, and revocation.
- `Tests/gatewayResilience.test.ts`: Unit and HTTP integration tests for v2 router-only failover, mid-stream SSE checkpoint continuation, stall watchdog, context budget pruning, task repo maps, JSON repair, duplicate loop guards, and test/patch self-healing.
- `Tests/codingAgentAndCloudflare.test.ts`: Unit and HTTP integration tests for Cloudflare `/v1/*` proxy routing, UI MCP connection secret masking, multi-server tool mirroring, auto-checkpoint + `agent/*` branch isolation, and Coding Agent self-healing/rollback.
- `Tests/unifiedProjectMemory.test.ts`: Unit and HTTP integration tests for categorized memory (`telegram`, `discord`, `coding_agent`, `project`), Project Blueprints, confirmation proposals, role-gated read tools, and Coding Agent memory sync.
- `Tests/taskRoleSwapping.test.ts`: Unit and HTTP integration tests for per-turn specialist/custom role swapping, casual chat auto-revert, security boundary preservation, and `/api/lilyai/roles/task*` endpoints.

### `Telegram/` (Telegram Adapter, Full Bot API & Mobile Control)
- `Telegram/types.ts`: Telegram configuration, update/outbound payload, and adapter contracts.
- `Telegram/adapter.ts`: `createTelegramAdapter()` normalizing updates, formatting replies, and sending outbound messages.
- `Telegram/restTypes.ts`: Shared Bot API response, keyboard, raw update, and config status contracts.
- `Telegram/validators.ts`: Chat/user ID validators, HTTPS SSRF URL validation, and `TelegramApiError`.
- `Telegram/restClient.ts`: Native `fetch` Bot API client and rate-limit retry handling.
- `Telegram/messagesApi.ts`: Send/edit/delete/forward/copy/pin messages, chat actions, and photo/document methods.
- `Telegram/commandsApi.ts`: Bot command CRUD, callback query acknowledgement, and mobile inline keyboard builder.
- `Telegram/updatesApi.ts`: `getMe`, webhook management, and `getUpdates` API methods.
- `Telegram/groupsApi.ts`: Group info, admin/member lookup, ban/unban/restrict, and forum topic methods.
- `Telegram/api.ts`: `createTelegramApi()` unifying all four Bot API resource clients.
- `Telegram/accessControl.ts`: `TELEGRAM_ALLOWED_USER_IDS` allowlist and constant-time webhook secret verification.
- `Telegram/updateProcessor.ts`: Shared webhook/polling update normalizer, allowlist gate, and reply dispatcher.
- `Telegram/polling.ts`: Managed `getUpdates` long-polling service (`start`, `stop`, `getStatus`).
- `Telegram/httpHelpers.ts`: Express error-handling wrapper and query/body/ID validators.
- `Telegram/routesMessages.ts`: Express routes for messages, pins, actions, and media.
- `Telegram/routesCommandsWebhook.ts`: Express routes for `/health`, `/me`, commands, callbacks, and verified `/webhook`.
- `Telegram/routesGroupsPolling.ts`: Express routes for polling control, updates, chats, and moderation.
- `Telegram/httpRouter.ts`: `createTelegramExpressRouter()` mounting all `/api/telegram/*` routes.
- `Telegram/lilyAiCapability.ts`: `createTelegramCapabilityHandler()` mapping `LilyAi` invocations to `TelegramApi`.
- `Telegram/mobileRoutes.ts`: `registerTelegramMobileRoutes()` registering `/start`, `/menu`, `/status`, `/routes`, `/tools`, and `/mcp`.
- `Telegram/index.ts`: Public barrel exports for `Telegram`.
- `Telegram/README.md`: Domain documentation for `Telegram`.

### `Tools/` (Local Tool Registry, Websearch & Web Research)
- `Tools/types.ts`: Tool context, registry, `web.search`, and `web.research` input/output contracts.
- `Tools/registry.ts`: `createToolRegistry()` managing tool registration and safe execution.
- `Tools/urlSafety.ts`: `ToolInputError`, public `http:`/`https:` URL validator, DNS private-IP blocker, redirect verifier, and bounded fetch helper.
- `Tools/htmlExtractor.ts`: Deterministic HTML entity decoder, metadata/heading extractor, plain-text stripper, and sentence ranker.
- `Tools/searchProviders.ts`: Zero-key DuckDuckGo HTML/Instant search parser with automatic Wikipedia fallback (`runWebSearch()`).
- `Tools/webResearch.ts`: Concurrent multi-page research pipeline compiling ranked findings and source citations (`runWebResearch()`).
- `Tools/webTools.ts`: `registerDefaultWebTools()` registering `web.search` and `web.research`.
- `Tools/httpRouter.ts`: `createToolsExpressRouter()` exposing `/api/tools/*` health, list, sync, search, research, and execute routes.
- `Tools/index.ts`: Public barrel exports for `Tools`.
- `Tools/README.md`: Domain documentation for `Tools`.

### `Mcp/` (Universal MCP Port & HTTP Endpoint Bridge)
- `Mcp/types.ts`: MCP server config, auth modes (`none`, `bearer`, `header`, `basic`), masked views, HTTP/JSON-RPC request, and bridge contracts.
- `Mcp/validators.ts`: `McpPortError`, `assertMcpServerId()`, public HTTPS + explicit localhost URL validator, origin-locked sub-path resolver, and HTTP method/header checks.
- `Mcp/authHeaders.ts`: Server-side auth header builder (`Bearer`, custom header, `Basic`) and token masking helpers (`maskAuthConfig()`, `sanitizeServerView()`).
- `Mcp/persistence.ts`: Path-confined JSON persistence (`mcp-servers.json`) with `0o600` file permissions.
- `Mcp/httpTransport.ts`: Timeout-bounded native `fetch` wrapper with `redirect: 'manual'` and validated headers.
- `Mcp/jsonRpcClient.ts`: MCP JSON-RPC 2.0 client supporting JSON and SSE responses plus `initialize`, `tools/list`, and `tools/call`.
- `Mcp/serverRegistry.ts`: Server CRUD normalization, auth token preservation on updates, and persistence coordination.
- `Mcp/bridge.ts`: `createMcpBridge()` composing server registry, HTTP REST proxy, JSON-RPC dispatch, ping, and tool discovery.
- `Mcp/secretSync.ts`: `createMcpSecretSyncer()` syncing both env-configured MCP servers and UI-registered servers into `ToolRegistry`.
- `Mcp/multiServerSync.ts`: Multi-server MCP capability classifier (`read` vs `write` including LilySandbox tools), conflict-safe tool mirroring, and removal pruning.
- `Mcp/httpRouter.ts`: `createMcpExpressRouter()` exposing `/api/mcp/*` CRUD, sync, ping, discover, universal request, and capability invocation routes.
- `Mcp/index.ts`: Public barrel exports for `Mcp`.
- `Mcp/README.md`: Domain documentation for `Mcp`.
