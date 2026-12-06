# LilyAi

Central router and orchestrator coordinating **Discord**, **Telegram**, **Tools**, and **Mcp**.

## Responsibilities

- Define platform-agnostic message, route, and response contracts (`types.ts`).
- Match incoming normalized messages against registered rules and dispatch to capability handlers (`router.ts`).
- Wire channel adapters and capability registries together (`orchestrator.ts`).
