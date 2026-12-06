import {Router} from 'express';
import type {DiscordApi} from './api.ts';
import {mountChannelRoutes} from './routesChannels.ts';
import {mountCommandRoutes} from './routesCommands.ts';
import {mountGuildsAndModRoutes} from './routesGuildsMod.ts';
import {mountMessageRoutes} from './routesMessages.ts';

export function createDiscordExpressRouter(api: DiscordApi): Router {
  const router = Router();
  mountChannelRoutes(router, api);
  mountMessageRoutes(router, api);
  mountCommandRoutes(router, api);
  mountGuildsAndModRoutes(router, api);
  return router;
}
