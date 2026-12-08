import type {Router} from 'express';
import type {DiscordGateway} from './gateway.ts';

export function mountDiscordGatewayRoutes(
  router: Router,
  gateway?: DiscordGateway,
): void {
  if (!gateway) return;

  router.post('/gateway/start', (_req, res) => {
    res.json({ok: true, data: gateway.start()});
  });

  router.post('/gateway/stop', (_req, res) => {
    res.json({ok: true, data: gateway.stop()});
  });

  router.get('/gateway/status', (_req, res) => {
    res.json({ok: true, data: gateway.getStatus()});
  });
}
