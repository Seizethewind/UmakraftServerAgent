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
- `wrangler.toml`: Unified Cloudflare Worker configuration serving `./dist` SPA assets, proxying `/api/*`, and running the `*/5 * * * *` keep-alive cron.
- `wrangler.keepalive.toml`: Standalone Cloudflare Cron Worker configuration if deploying keep-alive separately.
- `public/_headers`: Cache headers for immutable static assets and uncached `/index.html` and `/api/*` routes.
- `.env.example` / `.env.render.example` / `.env.cloudflare.example`: Active-stack environment variable templates ready for bulk dashboard import without typing variable names.
- `DEPLOYMENT.md`: Copy-ready Render and Cloudflare deployment commands.
- `CODEBASE_MAP.md`: This architectural map.

### `functions/api/` (Shared API Proxy Handler)
- `functions/api/[[path]].ts`: Shared `/api/*` proxy handler (`proxyApiRequest` + `onRequest`) forwarding requests to `RENDER_BACKEND_URL` with `Cache-Control: no-store`.
- `functions/api/proxyHelper.ts`: Strict HTTPS/localhost origin validator, `/api/*` path guard, and hop-by-hop header filter for the Cloudflare proxy.

### `workers/` (Cloudflare Edge Gateway & Scheduled Keep-Alive)
- `workers/edgeGateway.ts`: Unified Cloudflare Worker entry serving static assets (`ASSETS`), forwarding `/api/*` to Render, and running the 5-minute keep-alive cron.
- `workers/keepalive.ts`: Cloudflare Cron Worker helper pinging `${RENDER_BACKEND_URL}/api/health` every 5 minutes (`scheduled`) and exposing an on-demand JSON health check (`fetch`).

### `Frontend/` (Web Server & React Entry)
- `Frontend/Webserverstart.ts`: Exports `startWebServer()` running Express on port 3000 (`trust proxy`, CORS allowlist, `/api/*` 404 guard), hydrating Neon persistence, starting Telegram webhook/polling and Discord Gateway, and serving `/api/*` alongside Vite/static serving.
- `Frontend/deploymentRuntime.ts`: Production CORS middleware, Telegram webhook vs polling mode resolution, and graceful `SIGINT`/`SIGTERM` HTTP/channel shutdown.
- `Frontend/main.tsx`: React root mount entry importing `App.tsx` and `styles.css`.
- `Frontend/App.tsx`: Dark slate **Umakraft Server** workspace shell routing Boot Splash, Launcher Home, Live Monitor, WebChat, Configured Systems (`Config`), and `Settings`.
- `Frontend/components/AppIcons.tsx`: Custom SVG glyphs for `WebChat` (cloud with message inside), `Config` (crossed wrenches), `Discord`, `Telegram`, and `UmakraftEmblemIcon`.
- `Frontend/components/BootSplash.tsx`: Brief dark slate startup splash displaying `Umakraft Server` while initial system probes run.
- `Frontend/components/TopGearBar.tsx`: Top-left Gear menu bar listing `Home`, `Live Monitor`, `WebChat`, `Config`, and `Settings` (icon + function name) plus live probe refresh.
- `Frontend/components/LauncherHome.tsx`: Huge `Umakraft Server` display title with `WebChat`, `Config`, and `Settings` squircle app-icon tiles plus bottom `LilyAi` trigger opening `LiveMonitorView`.
- `Frontend/components/LiveMonitorView.tsx`: Dedicated dark-slate Live Monitor page displaying real-time working/ready status, token speed, `Lifetime`/`Today`/`Week`/`Month`/`Year` cards, and usage chart.
- `Frontend/components/MonitorSummaryCard.tsx`: Reusable time-window token summary card (`Read by model`, `Written by model`, call count) rendered in `LiveMonitorView`.
- `Frontend/components/MonitorUsageChart.tsx`: Stacked read/written token bar chart with `Day`, `Week`, `Month`, and `Year` timeframe controls.
- `Frontend/components/ConfiguredSystemsView.tsx`: Live `Discord`, `Telegram`, `Umakraft MCP`, `Neon DB`, `Model AI`, and `Inspector` tiles with connection state and selection grid.
- `Frontend/components/ConfiguredSystemDetail.tsx`: Selected integration detail panel with latency, Discord Gateway & Telegram polling toggles, one-tap MCP Sync, and embedded `DialogueInspector`.
- `Frontend/components/SettingsView.tsx`: Icon-first Settings view with `Neon DB`, `Backup`, `Search`, and `Health` tiles switching active control panels below.
- `Frontend/components/NeonDbPanel.tsx`: Neon Postgres & `pgvector` status, live embedding test trigger, compact 10-cell store metric grid, and backup export action.
- `Frontend/components/BackupPanel.tsx`: Active persistence driver, Neon sync / session export timestamps, and JSON snapshot export action.
- `Frontend/components/HealthTilePanel.tsx`: Web Server `/api/health` diagnostics, runtime mode, and live probe trigger.
- `Frontend/components/ConversationConsole.tsx`: Pure dark slate WebChat console with icon-and-name Role selector (`Lily`, `Researcher`, `Operator`), Reset action, icon-only empty state, and message composer.
- `Frontend/components/TurnMessageItem.tsx`: Clean directional user and assistant WebChat message bubbles without metadata or feedback buttons.
- `Frontend/components/DialogueInspector.tsx`: Live Dialogue State, six-point turn evaluation, and active model provider panel.
- `Frontend/components/HybridSearchPanel.tsx`: Live router embedding model probe (`Test Embedding`) and interactive semantic (`pgvector`) + full-text (`tsvector`) recall search tester.
- `Frontend/hooks/useSystemProbe.ts`: Client hook fetching `/api/health`, `/api/env/probe`, `/api/lilyai/persistence/status`, Telegram polling, Discord Gateway, and MCP sync actions.
- `Frontend/hooks/useLiveMonitor.ts`: Client hook polling `/api/lilyai/monitor/live` every 2 seconds while Live Monitor is active.
- `Frontend/hooks/buildSystemTiles.ts`: Pure mapper converting backend probe and persistence snapshots into Configured System tiles.
- `Frontend/hooks/buildSettingsTiles.ts`: Pure mapper converting persistence, embedding probe, and health snapshots into Settings tiles.
- `Frontend/hooks/useConversationSession.ts`: Client state hook hydrating recent 50 WebChat turns from Neon/local fallback and managing direct turns, roles, and resets.
- `Frontend/hooks/usePersistenceConsole.ts`: Client state hook polling `/api/lilyai/persistence/*` status, live embedding probe, hybrid search, and snapshot downloads.
- `Frontend/types/system.ts`: Shared TypeScript contracts for app views, environment probes, health snapshots, and configured system tiles.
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
- `LilyAi/Database/schema.ts`: Drizzle ORM PostgreSQL schema with `pgvector(1536)` columns across all persisted LilyAi and MCP tables.
- `LilyAi/Database/neonClient.ts`: `@neondatabase/serverless` HTTP client and idempotent schema/`pgvector`/GIN index bootstrapper.
- `LilyAi/Database/secretCipher.ts`: AES-256-GCM encryption/decryption helper for MCP server auth payloads at rest.
- `LilyAi/Database/embeddingService.ts`: OpenAI-compatible router `/embeddings` provider and live `probeEmbeddingStatus()` diagnostic (with optional Gemini fallback) feeding semantic vector recall.
- `LilyAi/Database/vectorMath.ts`: 1536-dimension vector fitting, L2 normalization, and pgvector literal serialization helpers.
- `LilyAi/Database/neonMemoryRepo.ts`: Neon repository for unbounded `memory_turns`, `memory_facts`, and hybrid fact search.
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
- `LilyAi/Database/neonDedupe.ts`: Cross-instance inbound message/update deduplicator backed by bounded memory and Neon `inbound_dedupe`.
- `LilyAi/Database/index.ts`: Public barrel exports for `LilyAi/Database`.
- `LilyAi/Knowledge/knowledgeStore.ts`: `createKnowledgeStore()` document notes store with keyword search, Neon hooks, and JSON fallback.
- `LilyAi/Learning/learningStore.ts`: `createLearningStore()` user preferences, feedback log, and conversation evaluations with optional JSON persistence.
- `LilyAi/Memory/jsonPersistence.ts`: Path-confined JSON persistence helper shared across Memory, Task, Personality, Knowledge, Learning, and Conversation.
- `LilyAi/Memory/memoryStore.ts`: `createMemoryStore()` managing conversation turns and named facts.
- `LilyAi/ModelRouter/modelRouter.ts`: `createModelRouter()` pluggable provider slot defaulting to `deterministic`.
- `LilyAi/ModelRouter/openAiProvider.ts`: `createOpenAiCompatibleProvider()` server-side OpenAI-compatible HTTP provider with deterministic fallback.
- `LilyAi/Personality/profiles.ts`: Built-in `lily`, `researcher`, and `operator` persona definitions and behavior rules.
- `LilyAi/Personality/personalityStore.ts`: `createPersonalityManager()` switching and persisting personality profiles.
- `LilyAi/Prompts/promptTemplates.ts`: Deterministic greeting, help, fallback, and system snapshot templates.
- `LilyAi/Response/responseComposer.ts`: `composeResponse()` shaping replies by active profile, learned preferences, and channel limits.
- `LilyAi/Role/roleStore.ts`: `createRoleManager()` resolving sender roles and gating capability access.
- `LilyAi/Router/router.ts`: `createRouter()` rule matching and capability dispatch engine.
- `LilyAi/Task/taskStore.ts`: `createTaskManager()` managing queued, active, completed, and cancelled tasks.
- `LilyAi/Topic/topicClassifier.ts`: `createTopicClassifier()` classifying messages into domain topics.
- `LilyAi/capabilityWiring.ts`: System capability handlers (`tool`, `mcp`, `discord`, `telegram`) and Behavior write/confirm hooks.
- `LilyAi/httpStateRoutes.ts`: Express routes for `/memory`, `/tasks`, and `/personality`.
- `LilyAi/httpAssistantRoutes.ts`: Express routes for `/profiles`, `/personality/profile`, `/knowledge`, `/learning`, `/models`, `/behavior`, and `/confirm`.
- `LilyAi/httpConversationRoutes.ts`: Express routes for `/conversation`, `/conversation/policy`, `/conversation/state/:conversationId`, and `/models/active`.
- `LilyAi/httpPersistenceRoutes.ts`: Express routes for `/monitor/live`, `/persistence/status`, `/persistence/probe-embedding`, `/persistence/search`, `/persistence/turns`, `/persistence/evaluations`, and `/persistence/snapshot`.
- `LilyAi/httpRouter.ts`: `createLilyAiExpressRouter()` exposing `/api/lilyai/*` endpoints.
- `LilyAi/mcpToolRoutes.ts`: Registers `/search`, `/research`, `/ask`, `/uma`, `/tool`, `/mcp-sync` routes and read/write MCP tool role gating.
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
- `Tests/deployment.test.ts`: Unit tests for Cloudflare `/api/*` proxy, 5-minute keep-alive worker, Render Node config, CORS allowlists, Telegram webhook/polling mode, and bulk env templates.
- `Tests/liveMonitor.test.ts`: Unit tests for `aggregateUsageRows()` time-window aggregation and `ModelRouter` token/latency telemetry.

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
- `Mcp/secretSync.ts`: `createMcpSecretSyncer()` loading `UMAKRAFT_MCP_URL` / `UMAKRAFT_MCP_API_KEY` (with aliases), auto-discovering 30 tools, classifying read/write access, and mirroring into `Tools`.
- `Mcp/httpRouter.ts`: `createMcpExpressRouter()` exposing `/api/mcp/*` CRUD, sync, ping, discover, universal request, and capability invocation routes.
- `Mcp/index.ts`: Public barrel exports for `Mcp`.
- `Mcp/README.md`: Domain documentation for `Mcp`.
