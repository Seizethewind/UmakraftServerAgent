import express, {type Express} from 'express';
import type {Server} from 'node:http';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createDiscordExpressRouter} from '../Discord/index.ts';
import {
  getSystemSecretsStatus,
  syncDotenvWithSystemSecrets,
} from '../LilyAi/envSecrets.ts';
import {
  createLilyAiExpressRouter,
  createLilyAiSystem,
  probeAllSystemSecrets,
} from '../LilyAi/index.ts';
import {createMcpExpressRouter} from '../Mcp/index.ts';
import {createTelegramExpressRouter} from '../Telegram/index.ts';
import {createToolsExpressRouter} from '../Tools/index.ts';
import {
  createCorsMiddleware,
  parseAllowedCorsOrigins,
  registerGracefulShutdown,
  shouldAutoStartChannels,
  startTelegramTransport,
} from './deploymentRuntime.ts';

syncDotenvWithSystemSecrets();

export interface WebServerOptions {
  port?: number;
  host?: string;
  isProduction?: boolean;
}

export interface WebServerInstance {
  app: Express;
  server: Server;
  port: number;
  host: string;
}

export async function startWebServer(
  options: WebServerOptions = {},
): Promise<WebServerInstance> {
  const port = options.port ?? Number(process.env.PORT ?? 3000);
  const host = options.host ?? '0.0.0.0';
  const isProduction =
    options.isProduction ?? process.env.NODE_ENV === 'production';

  const app = express();
  app.set('trust proxy', 1);
  app.use(createCorsMiddleware(parseAllowedCorsOrigins()));
  app.use(express.json());

  const lilyAi = createLilyAiSystem();
  await lilyAi.initPersistence();

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'lilyai-router',
      mode: isProduction ? 'production' : 'development',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  app.get('/api/env', (_req, res) => {
    res.json({
      ok: true,
      secrets: getSystemSecretsStatus(),
    });
  });

  app.get('/api/env/probe', async (_req, res) => {
    const report = await probeAllSystemSecrets({
      discordApi: lilyAi.discordApi,
      telegramApi: lilyAi.telegramApi,
      mcpSync: lilyAi.mcpSync,
      modelRouter: lilyAi.modelRouter,
    });
    res.status(report.allConfiguredWorking ? 200 : 502).json({
      ok: report.allConfiguredWorking,
      ...report,
    });
  });

  app.use('/api/discord', createDiscordExpressRouter(lilyAi.discordApi, lilyAi.discordGateway));
  app.use(
    '/api/telegram',
    createTelegramExpressRouter({
      api: lilyAi.telegramApi,
      poller: lilyAi.telegramPoller,
      processUpdate: lilyAi.processTelegramUpdate,
    }),
  );
  app.use(
    '/api/tools',
    createToolsExpressRouter(lilyAi.tools, {onSync: () => lilyAi.mcpSync.sync()}),
  );
  app.use(
    '/api/mcp',
    createMcpExpressRouter(lilyAi.mcp, {syncer: lilyAi.mcpSync}),
  );
  app.use('/api/lilyai', createLilyAiExpressRouter(lilyAi));

  app.use('/api', (_req, res) => {
    res.status(404).json({ok: false, error: 'API route not found.'});
  });

  if (!isProduction) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  if (shouldAutoStartChannels(isProduction)) {
    if (lilyAi.telegramApi.rest.getConfigStatus().hasBotToken) {
      await startTelegramTransport({
        api: lilyAi.telegramApi,
        poller: lilyAi.telegramPoller,
      });
    }
    if (lilyAi.discordApi.rest.getConfigStatus().hasBotToken) {
      lilyAi.discordGateway.start();
    }
  }

  const server = await new Promise<Server>((resolve) => {
    const listening = app.listen(port, host, () => {
      resolve(listening);
    });
  });

  registerGracefulShutdown(server, () => {
    lilyAi.telegramPoller.stop();
    lilyAi.discordGateway.stop();
  });

  return {app, server, port, host};
}

const entryArg = process.argv[1];
if (entryArg && pathToFileURL(path.resolve(entryArg)).href === import.meta.url) {
  startWebServer().catch((error) => {
    console.error('Failed to start web server:', error);
    process.exit(1);
  });
}
