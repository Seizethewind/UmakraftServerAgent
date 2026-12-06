# LilyAi Router

Central routing and orchestration hub connecting **Discord** and **Telegram** messaging channels with **Tools** and **Mcp** capabilities.

## Structure

- [Codebase Map](./CODEBASE_MAP.md) — Complete directory, module, and dependency reference.
- `LilyAi/` — Central router, normalization contracts, and system orchestrator.
- `Discord/` — Discord channel adapter and event normalization.
- `Telegram/` — Telegram channel adapter and update normalization.
- `Tools/` — Local tool registry and typed execution contracts.
- `Mcp/` — Model Context Protocol server registry and capability bridge.

## Verification

- `npm run build` and `npm run lint` run TypeScript type-checking (`tsc --noEmit`) across all five domain directories.
