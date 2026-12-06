# Telegram

Channel adapter for Telegram updates and outbound replies.

## Responsibilities

- Define Telegram configuration and update payload types (`types.ts`).
- Normalize Telegram updates into `NormalizedMessage` envelopes for `LilyAi` and format `RouteResponse` replies (`adapter.ts`).
