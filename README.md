# LilyAi Router

Central routing and orchestration hub connecting **Discord** and **Telegram** messaging channels with **Tools** and **Mcp** capabilities.

## Structure

- [Codebase Map](./CODEBASE_MAP.md) — Complete directory, module, and dependency reference.
- `Frontend/` — Express + Vite web server entry (`Webserverstart.ts`) and React shell.
- `LilyAi/` — Central router, normalization contracts, and system orchestrator.
- `Discord/` — Discord channel adapter and event normalization.
- `Telegram/` — Telegram channel adapter and update normalization.
- `Tools/` — Local tool registry and typed execution contracts.
- `Mcp/` — Model Context Protocol server registry and capability bridge.

## Scripts & Verification

- `npm run dev` starts `Frontend/Webserverstart.ts` in development mode on port 3000.
- `npm run start` starts `Frontend/Webserverstart.ts` in production mode serving `dist/`.
- `npm run build` bundles the frontend with Vite and runs `tsc --noEmit`.
- `npm run lint` runs TypeScript type-checking (`tsc --noEmit`) across all six directories.
