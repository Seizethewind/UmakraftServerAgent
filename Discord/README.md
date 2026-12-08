# Discord

Channel adapter, full Discord REST API v10 client, and Express HTTP routes.

## Responsibilities

- Define Discord adapter contracts (`types.ts`) and REST transport types (`restTypes.ts`).
- Normalize Discord messages, format replies, and deliver outbound messages (`adapter.ts`).
- Execute authenticated Discord REST v10 calls with Snowflake validation and rate-limit handling (`restClient.ts`, `api.ts`).
- Provide resource modules for channels/threads/permissions (`channelsApi.ts`), messages/reactions (`messagesApi.ts`), slash commands/interactions (`commandsApi.ts`), guilds/members/roles (`guildsApi.ts`), and webhooks/moderation (`webhooksModApi.ts`).
- Expose `/api/discord/*` Express routes (`httpHelpers.ts`, `routesChannels.ts`, `routesMessages.ts`, `routesCommands.ts`, `routesGuildsMod.ts`, `routesGateway.ts`, `httpRouter.ts`) and `LilyAi` capability dispatch (`lilyAiCapability.ts`).
- Maintain a live Discord Gateway v10 WebSocket listener for DMs, mentions, and `!lily` commands (`gateway.ts`, `gatewayHelpers.ts`).
