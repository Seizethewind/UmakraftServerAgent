import {Router} from 'express';
import {
  mountTelegramCommandsAndWebhookRoutes,
  type TelegramRouteContext,
} from './routesCommandsWebhook.ts';
import {mountTelegramGroupsAndPollingRoutes} from './routesGroupsPolling.ts';
import {mountTelegramMessageRoutes} from './routesMessages.ts';

export function createTelegramExpressRouter(ctx: TelegramRouteContext): Router {
  const router = Router();
  mountTelegramMessageRoutes(router, ctx.api);
  mountTelegramCommandsAndWebhookRoutes(router, ctx);
  mountTelegramGroupsAndPollingRoutes(router, ctx);
  return router;
}
