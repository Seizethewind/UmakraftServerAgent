# Codebase Map

This document reflects the actual structure, file responsibilities, and dependency boundaries of the repository.

## Architecture Overview

- **Channel Adapters (`Discord/`, `Telegram/`)**: Normalize platform-specific events into `NormalizedMessage` envelopes, forward them to `LilyAiRouter.dispatch()`, and format `RouteResponse` replies.
- **Central Router (`LilyAi/`)**: Owns the core messaging contracts, route resolution, capability dispatch, and system-wide orchestration across channels, tools, and MCP.
- **Capability Providers (`Tools/`, `Mcp/`)**: Self-contained registries for local executable tools and Model Context Protocol server bridges, invoked exclusively through `LilyAi`.

## Dependency Rules

1. `LilyAi/types.ts` is a leaf contract file with zero external or sibling imports.
2. `Tools/` and `Mcp/` are self-contained and never import from `Discord/`, `Telegram/`, or `LilyAi/`.
3. `Discord/` and `Telegram/` depend only on `LilyAi/types.ts`.
4. `LilyAi/orchestrator.ts` composes `LilyAi/router.ts`, `Discord/`, `Telegram/`, `Tools/`, and `Mcp/` together without circular dependencies.

## Directory & File Inventory

### Root
- `package.json`: Project metadata, dependencies, and `tsc --noEmit` build/lint scripts.
- `tsconfig.json`: TypeScript compiler settings (`ES2022`, `bundler` resolution, `noEmit: true`).
- `metadata.json`: AI Studio application metadata (`LilyAi Router`).
- `index.html`: Deferred frontend HTML shell (no active UI scripts yet).
- `vite.config.ts`: Preserved Vite configuration for future frontend work.
- `.env.example`: Environment variable template.
- `README.md`: Repository entry overview.
- `CODEBASE_MAP.md`: This architectural map.

### `LilyAi/` (Central Router & Orchestrator)
- `LilyAi/types.ts`: Channel, normalized message, route rule, and router interface contracts.
- `LilyAi/router.ts`: `createRouter()` implementation for route matching and capability dispatch.
- `LilyAi/orchestrator.ts`: `createLilyAiSystem()` factory wiring `Discord`, `Telegram`, `Tools`, and `Mcp` to the router.
- `LilyAi/index.ts`: Public barrel exports for `LilyAi`.
- `LilyAi/README.md`: Domain documentation for `LilyAi`.

### `Discord/` (Discord Channel Adapter)
- `Discord/types.ts`: Discord configuration, inbound/outbound payload, and adapter contracts.
- `Discord/adapter.ts`: `createDiscordAdapter()` normalizing Discord events and formatting replies.
- `Discord/index.ts`: Public barrel exports for `Discord`.
- `Discord/README.md`: Domain documentation for `Discord`.

### `Telegram/` (Telegram Channel Adapter)
- `Telegram/types.ts`: Telegram configuration, update/outbound payload, and adapter contracts.
- `Telegram/adapter.ts`: `createTelegramAdapter()` normalizing Telegram updates and formatting replies.
- `Telegram/index.ts`: Public barrel exports for `Telegram`.
- `Telegram/README.md`: Domain documentation for `Telegram`.

### `Tools/` (Local Tool Registry)
- `Tools/types.ts`: Tool context, definition, execution result, and registry contracts.
- `Tools/registry.ts`: `createToolRegistry()` managing tool registration and safe execution.
- `Tools/index.ts`: Public barrel exports for `Tools`.
- `Tools/README.md`: Domain documentation for `Tools`.

### `Mcp/` (Model Context Protocol Bridge)
- `Mcp/types.ts`: MCP server config, capability descriptor, invocation result, and bridge contracts.
- `Mcp/bridge.ts`: `createMcpBridge()` managing server registration, capability lookup, and invocation.
- `Mcp/index.ts`: Public barrel exports for `Mcp`.
- `Mcp/README.md`: Domain documentation for `Mcp`.
