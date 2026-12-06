# Telegram

Channel adapter, full Telegram Bot API client, mobile control router, webhook/polling receivers, and Express HTTP routes.

## Responsibilities

- Define Telegram adapter contracts (`types.ts`) and Bot API transport types (`restTypes.ts`).
- Execute authenticated Bot API calls with ID/HTTPS validation and rate-limit handling (`validators.ts`, `restClient.ts`, `api.ts`).
- Provide resource modules for messages/replies/media (`messagesApi.ts`), commands/keyboards/callbacks (`commandsApi.ts`), webhooks/polling/bot info (`updatesApi.ts`), and groups/moderation (`groupsApi.ts`).
- Enforce mobile user allowlist and constant-time webhook secret verification (`accessControl.ts`, `updateProcessor.ts`, `polling.ts`).
- Expose `/api/telegram/*` Express routes (`httpHelpers.ts`, `routesMessages.ts`, `routesCommandsWebhook.ts`, `routesGroupsPolling.ts`, `httpRouter.ts`), `'telegram'` capability dispatch (`lilyAiCapability.ts`), and mobile control commands (`mobileRoutes.ts`).
