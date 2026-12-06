# Discord

Channel adapter for Discord inbound events and outbound replies.

## Responsibilities

- Define Discord configuration and payload types (`types.ts`).
- Normalize Discord messages into `NormalizedMessage` envelopes for `LilyAi` and format `RouteResponse` replies (`adapter.ts`).
