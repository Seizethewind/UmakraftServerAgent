import type {Router} from 'express';
import type {TelegramApi} from './api.ts';
import {
  requireBodyObject,
  requireMessageId,
  withTelegramErrorHandling,
} from './httpHelpers.ts';
import type {
  SendTelegramMediaPayload,
  SendTelegramMessagePayload,
  TelegramChatAction,
} from './messagesApi.ts';
import {TelegramApiError} from './restClient.ts';

export function mountTelegramMessageRoutes(
  router: Router,
  api: TelegramApi,
): void {
  router.post(
    '/messages/:chatId',
    withTelegramErrorHandling(async (req, res) => {
      const data = await api.messages.sendMessage(
        req.params.chatId,
        requireBodyObject(req) as unknown as SendTelegramMessagePayload,
      );
      res.json({ok: true, data});
    }),
  );

  router.patch(
    '/messages/:chatId/:messageId',
    withTelegramErrorHandling(async (req, res) => {
      const data = await api.messages.editMessageText(
        req.params.chatId,
        requireMessageId(req.params.messageId),
        requireBodyObject(req) as unknown as SendTelegramMessagePayload,
      );
      res.json({ok: true, data});
    }),
  );

  router.delete(
    '/messages/:chatId/:messageId',
    withTelegramErrorHandling(async (req, res) => {
      const data = await api.messages.deleteMessage(
        req.params.chatId,
        requireMessageId(req.params.messageId),
      );
      res.json({ok: true, data});
    }),
  );

  router.post(
    '/messages/:chatId/forward',
    withTelegramErrorHandling(async (req, res) => {
      const body = requireBodyObject(req);
      if (!body.fromChatId || typeof body.messageId !== 'number') {
        throw new TelegramApiError(
          'Fields "fromChatId" and numeric "messageId" are required.',
          400,
        );
      }
      const data = await api.messages.forwardMessage(
        req.params.chatId,
        String(body.fromChatId),
        body.messageId,
      );
      res.json({ok: true, data});
    }),
  );

  router.post(
    '/messages/:chatId/copy',
    withTelegramErrorHandling(async (req, res) => {
      const body = requireBodyObject(req);
      if (!body.fromChatId || typeof body.messageId !== 'number') {
        throw new TelegramApiError(
          'Fields "fromChatId" and numeric "messageId" are required.',
          400,
        );
      }
      const data = await api.messages.copyMessage(
        req.params.chatId,
        String(body.fromChatId),
        body.messageId,
        typeof body.caption === 'string' ? body.caption : undefined,
      );
      res.json({ok: true, data});
    }),
  );

  router.put(
    '/messages/:chatId/:messageId/pin',
    withTelegramErrorHandling(async (req, res) => {
      const data = await api.messages.pinMessage(
        req.params.chatId,
        requireMessageId(req.params.messageId),
      );
      res.json({ok: true, data});
    }),
  );

  router.delete(
    '/messages/:chatId/:messageId/pin',
    withTelegramErrorHandling(async (req, res) => {
      const data = await api.messages.unpinMessage(
        req.params.chatId,
        requireMessageId(req.params.messageId),
      );
      res.json({ok: true, data});
    }),
  );

  router.post(
    '/messages/:chatId/action',
    withTelegramErrorHandling(async (req, res) => {
      const body = requireBodyObject(req);
      const action = (body.action ?? 'typing') as TelegramChatAction;
      const data = await api.messages.sendChatAction(req.params.chatId, action);
      res.json({ok: true, data});
    }),
  );

  router.post(
    '/messages/:chatId/photo',
    withTelegramErrorHandling(async (req, res) => {
      const data = await api.messages.sendPhoto(
        req.params.chatId,
        requireBodyObject(req) as unknown as SendTelegramMediaPayload,
      );
      res.json({ok: true, data});
    }),
  );

  router.post(
    '/messages/:chatId/document',
    withTelegramErrorHandling(async (req, res) => {
      const data = await api.messages.sendDocument(
        req.params.chatId,
        requireBodyObject(req) as unknown as SendTelegramMediaPayload,
      );
      res.json({ok: true, data});
    }),
  );
}
