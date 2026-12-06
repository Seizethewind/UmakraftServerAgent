import type {Router} from 'express';
import {verifyWebhookSecretHeader} from './accessControl.ts';
import type {TelegramApi} from './api.ts';
import {
  DEFAULT_MOBILE_COMMANDS,
  type AnswerCallbackPayload,
  type TelegramBotCommand,
} from './commandsApi.ts';
import {requireBodyObject, withTelegramErrorHandling} from './httpHelpers.ts';
import type {TelegramPoller} from './polling.ts';
import {TelegramApiError} from './restClient.ts';
import type {TelegramRawUpdate} from './restTypes.ts';
import type {ProcessedUpdateResult} from './updateProcessor.ts';
import type {SetWebhookPayload} from './updatesApi.ts';

export interface TelegramRouteContext {
  api: TelegramApi;
  poller: TelegramPoller;
  processUpdate: (raw: TelegramRawUpdate) => Promise<ProcessedUpdateResult>;
}

export function mountTelegramCommandsAndWebhookRoutes(
  router: Router,
  ctx: TelegramRouteContext,
): void {
  const {api, poller, processUpdate} = ctx;

  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      data: {
        ...api.rest.getConfigStatus(),
        polling: poller.getStatus(),
      },
    });
  });

  router.get(
    '/me',
    withTelegramErrorHandling(async (_req, res) => {
      const data = await api.updates.getMe();
      res.json({ok: true, data});
    }),
  );

  router.get(
    '/commands',
    withTelegramErrorHandling(async (_req, res) => {
      const data = await api.commands.getMyCommands();
      res.json({ok: true, data});
    }),
  );

  router.put(
    '/commands',
    withTelegramErrorHandling(async (req, res) => {
      const body = requireBodyObject(req);
      const commands = Array.isArray(body.commands)
        ? (body.commands as TelegramBotCommand[])
        : DEFAULT_MOBILE_COMMANDS;
      const data = await api.commands.setMyCommands(commands);
      res.json({ok: true, data});
    }),
  );

  router.delete(
    '/commands',
    withTelegramErrorHandling(async (_req, res) => {
      const data = await api.commands.deleteMyCommands();
      res.json({ok: true, data});
    }),
  );

  router.post(
    '/callbacks/answer',
    withTelegramErrorHandling(async (req, res) => {
      const data = await api.commands.answerCallbackQuery(
        requireBodyObject(req) as unknown as AnswerCallbackPayload,
      );
      res.json({ok: true, data});
    }),
  );

  router.get(
    '/webhook/info',
    withTelegramErrorHandling(async (_req, res) => {
      const data = await api.updates.getWebhookInfo();
      res.json({ok: true, data});
    }),
  );

  router.post(
    '/webhook/set',
    withTelegramErrorHandling(async (req, res) => {
      const data = await api.updates.setWebhook(
        requireBodyObject(req) as unknown as SetWebhookPayload,
      );
      res.json({ok: true, data});
    }),
  );

  router.delete(
    '/webhook',
    withTelegramErrorHandling(async (_req, res) => {
      const data = await api.updates.deleteWebhook(false);
      res.json({ok: true, data});
    }),
  );

  router.post(
    '/webhook',
    withTelegramErrorHandling(async (req, res) => {
      const verified = verifyWebhookSecretHeader(
        req.header('x-telegram-bot-api-secret-token'),
        api.rest.getWebhookSecret(),
      );
      if (!verified.ok) {
        res.status(verified.status).json({ok: false, error: verified.error});
        return;
      }

      const body = requireBodyObject(req);
      if (typeof body.update_id !== 'number') {
        throw new TelegramApiError('Valid Telegram update payload required.', 400);
      }

      const result = await processUpdate(body as unknown as TelegramRawUpdate);
      if (result.reason === 'UNAUTHORIZED_USER') {
        res.status(403).json({
          ok: false,
          error: 'Sender is not in TELEGRAM_ALLOWED_USER_IDS.',
          data: result,
        });
        return;
      }

      res.json({ok: true, data: result});
    }),
  );
}
