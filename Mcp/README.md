# Mcp

Universal Model Context Protocol port and HTTP REST endpoint bridge with per-endpoint URL and auth token management.

## Responsibilities

- Define server, auth, JSON-RPC, and HTTP REST contracts (`types.ts`).
- Enforce public HTTPS / explicit localhost URL rules, server IDs, HTTP methods, header names, and origin-locked sub-paths (`validators.ts`).
- Resolve Bearer, custom header, and Basic auth tokens with masked API views (`authHeaders.ts`).
- Persist registered endpoint configs in `mcp-servers.json` inside `LILYAI_DATA_DIR` (`persistence.ts`).
- Execute timeout-bounded, redirect-blocked HTTP requests (`httpTransport.ts`) and MCP JSON-RPC 2.0 calls over JSON or SSE (`jsonRpcClient.ts`).
- Manage endpoint registry (`serverRegistry.ts`), ping, MCP tool discovery, and capability dispatch (`bridge.ts`).
- Auto-register and sync secret-configured MCP endpoints and 30 remote tools with read/write classification (`secretSync.ts`).
- Expose `/api/mcp/*` Express routes including `POST /api/mcp/sync` (`httpRouter.ts`) and public exports (`index.ts`).
