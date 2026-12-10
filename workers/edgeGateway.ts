import {proxyApiRequest} from '../functions/api/[[path]].ts';
import keepAliveWorker, {type KeepAliveEnv} from './keepalive.ts';

interface AssetsBinding {
  fetch: (request: Request) => Promise<Response>;
}

export interface EdgeGatewayEnv extends KeepAliveEnv {
  ASSETS?: AssetsBinding;
}

interface WorkerExecutionContext {
  waitUntil: (promise: Promise<unknown>) => void;
}

export default {
  async fetch(request: Request, env: EdgeGatewayEnv): Promise<Response> {
    const {pathname} = new URL(request.url);
    if (
      pathname === '/api' ||
      pathname.startsWith('/api/') ||
      pathname === '/v1' ||
      pathname.startsWith('/v1/')
    ) {
      return proxyApiRequest(request, env);
    }
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Static asset binding not configured.', {status: 500});
  },

  async scheduled(
    controller: unknown,
    env: EdgeGatewayEnv,
    ctx: WorkerExecutionContext,
  ): Promise<void> {
    return keepAliveWorker.scheduled(controller, env, ctx);
  },
};
