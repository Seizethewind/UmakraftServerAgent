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
- `package.json`: Project metadata, `dev`/`start` scripts launching `Frontend/Webserverstart.ts`, and `vite build && tsc --noEmit` build verification.
- `tsconfig.json`: TypeScript compiler settings (`ES2022`, `bundler` resolution, `noEmit: true`).
- `metadata.json`: AI Studio application metadata (`LilyAi Router`).
- `index.html`: HTML shell loading typography and `/Frontend/main.tsx`.
- `vite.config.ts`: Vite + React + Tailwind configuration.
- `.env.example`: Environment variable template.
- `README.md`: Repository entry overview.
- `CODEBASE_MAP.md`: This architectural map.

### `Frontend/` (Web Server & React Entry)
- `Frontend/Webserverstart.ts`: Exports `startWebServer()` running Express on port 3000 with `/api/health`, mounted `/api/discord/*`, `/api/telegram/*`, `/api/tools/*`, `/api/mcp/*`, and `/api/lilyai/*` routes, and Vite dev/static serving.
- `Frontend/main.tsx`: React root mount entry importing `App.tsx` and `styles.css`.
- `Frontend/App.tsx`: Developer workspace UI verifying `/api/health`, hosting the LilyAi Conversation Console, and displaying connected domains.
- `Frontend/components/ConversationConsole.tsx`: Multi-channel conversation tester with profile switching, starter prompts, and message composer.
- `Frontend/components/TurnMessageItem.tsx`: Individual conversation turn display with helpful/needs-work feedback actions.
- `Frontend/components/DialogueInspector.tsx`: Live Dialogue State, six-point turn evaluation, and active model provider panel.
- `Frontend/hooks/useConversationSession.ts`: Client state hook managing `/api/lilyai/*` chat turns, profiles, feedback, and session resets.
- `Frontend/types/conversation.ts`: Shared frontend TypeScript contracts for conversation traces and model providers.
- `Frontend/styles.css`: Tailwind CSS v4 imports and typography theme tokens.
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
- `LilyAi/Knowledge/knowledgeStore.ts`: `createKnowledgeStore()` document notes store with keyword search and optional JSON persistence.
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
- `LilyAi/httpRouter.ts`: `createLilyAiExpressRouter()` exposing `/api/lilyai/*` endpoints.
- `LilyAi/mcpToolRoutes.ts`: Registers `/search`, `/research`, `/ask`, `/uma`, `/tool`, `/mcp-sync` routes and read/write MCP tool role gating.
- `LilyAi/orchestrator.ts`: `createLilyAiSystem()` wiring all 15 LilyAi subsystems, auto MCP sync, and `Discord`, `Telegram`, `Tools`, and `Mcp`.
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
- `Discord/httpRouter.ts`: `createDiscordExpressRouter()` mounting all `/api/discord/*` routes.
- `Discord/lilyAiCapability.ts`: `createDiscordCapabilityHandler()` mapping `LilyAi` invocations to `DiscordApi`.
- `Discord/index.ts`: Public barrel exports for `Discord`.
- `Discord/README.md`: Domain documentation for `Discord`.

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
