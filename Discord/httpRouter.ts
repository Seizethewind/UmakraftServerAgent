import {Router} from 'express';
import type {DiscordApi} from './api.ts';
import type {DiscordGateway} from './gateway.ts';
import {mountChannelRoutes} from './routesChannels.ts';
import {mountCommandRoutes} from './routesCommands.ts';
import {mountDiscordGatewayRoutes} from './routesGateway.ts';
import {mountGuildsAndModRoutes} from './routesGuildsMod.ts';
import {mountMessageRoutes} from './routesMessages.ts';

export function createDiscordExpressRouter(
  api: DiscordApi,
  gateway?: DiscordGateway,
): Router {
  const router = Router();
  mountChannelRoutes(router, api);
  mountMessageRoutes(router, api);
  mountCommandRoutes(router, api);
  mountGuildsAndModRoutes(router, api);
  mountDiscordGatewayRoutes(router, gateway);
  return router;
}
