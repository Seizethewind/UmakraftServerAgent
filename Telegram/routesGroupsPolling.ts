import type {Router} from 'express';
import type {RestrictMemberPayload} from './groupsApi.ts';
import {
  queryNumber,
  requireBodyObject,
  withTelegramErrorHandling,
} from './httpHelpers.ts';
import {TelegramApiError} from './restClient.ts';
import type {TelegramRouteContext} from './routesCommandsWebhook.ts';

export function mountTelegramGroupsAndPollingRoutes(
  router: Router,
  ctx: TelegramRouteContext,
): void {
  const {api, poller} = ctx;

  router.post('/polling/start', (_req, res) => {
    res.json({ok: true, data: poller.start()});
  });

  router.post('/polling/stop', (_req, res) => {
    res.json({ok: true, data: poller.stop()});
  });

  router.get('/polling/status', (_req, res) => {
    res.json({ok: true, data: poller.getStatus()});
  });

  router.get(
    '/updates',
    withTelegramErrorHandling(async (req, res) => {
      const data = await api.updates.getUpdates({
        offset: queryNumber(req, 'offset'),
        limit: queryNumber(req, 'limit'),
        timeout: queryNumber(req, 'timeout'),
      });
      res.json({ok: true, data});
    }),
  );

  router.get(
    '/chats/:chatId',
    withTelegramErrorHandling(async (req, res) => {
      const data = await api.groups.getChat(req.params.chatId);
      res.json({ok: true, data});
    }),
  );

  router.get(
    '/chats/:chatId/admins',
    withTelegramErrorHandling(async (req, res) => {
      const data = await api.groups.getChatAdministrators(req.params.chatId);
      res.json({ok: true, data});
    }),
  );

  router.get(
    '/chats/:chatId/members/count',
    withTelegramErrorHandling(async (req, res) => {
      const data = await api.groups.getChatMemberCount(req.params.chatId);
      res.json({ok: true, data});
    }),
  );

  router.get(
    '/chats/:chatId/members/:userId',
    withTelegramErrorHandling(async (req, res) => {
      const data = await api.groups.getChatMember(
        req.params.chatId,
        req.params.userId,
      );
      res.json({ok: true, data});
    }),
  );

  router.patch(
    '/chats/:chatId/title',
    withTelegramErrorHandling(async (req, res) => {
      const body = requireBodyObject(req);
      if (typeof body.title !== 'string' || !body.title.trim()) {
        throw new TelegramApiError('Field "title" must be a non-empty string.', 400);
      }
      const data = await api.groups.setChatTitle(req.params.chatId, body.title);
      res.json({ok: true, data});
    }),
  );

  router.patch(
    '/chats/:chatId/description',
    withTelegramErrorHandling(async (req, res) => {
      const body = requireBodyObject(req);
      if (typeof body.description !== 'string') {
        throw new TelegramApiError('Field "description" must be a string.', 400);
      }
      const data = await api.groups.setChatDescription(
        req.params.chatId,
        body.description,
      );
      res.json({ok: true, data});
    }),
  );

  router.put(
    '/moderation/:chatId/ban/:userId',
    withTelegramErrorHandling(async (req, res) => {
      const body =
        req.body && typeof req.body === 'object'
          ? (req.body as {untilDate?: number; revokeMessages?: boolean})
          : {};
      const data = await api.groups.banChatMember(
        req.params.chatId,
        req.params.userId,
        body.untilDate,
        body.revokeMessages,
      );
      res.json({ok: true, data});
    }),
  );

  router.delete(
    '/moderation/:chatId/ban/:userId',
    withTelegramErrorHandling(async (req, res) => {
      const data = await api.groups.unbanChatMember(
        req.params.chatId,
        req.params.userId,
      );
      res.json({ok: true, data});
    }),
  );

  router.put(
    '/moderation/:chatId/restrict/:userId',
    withTelegramErrorHandling(async (req, res) => {
      const data = await api.groups.restrictChatMember(
        req.params.chatId,
        req.params.userId,
        requireBodyObject(req) as unknown as RestrictMemberPayload,
      );
      res.json({ok: true, data});
    }),
  );
}
