import type {Router} from 'express';
import type {DiscordApi} from './api.ts';
import {
  auditReason,
  queryNumber,
  queryString,
  requireBodyObject,
  withDiscordErrorHandling,
} from './httpHelpers.ts';
import type {SendMessagePayload} from './messagesApi.ts';
import {DiscordApiError} from './restClient.ts';

export function mountMessageRoutes(router: Router, api: DiscordApi): void {
  router.get(
    '/channels/:channelId/messages',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.messages.listMessages(req.params.channelId, {
        around: queryString(req, 'around'),
        before: queryString(req, 'before'),
        after: queryString(req, 'after'),
        limit: queryNumber(req, 'limit'),
      });
      res.json({ok: true, data});
    }),
  );

  router.get(
    '/channels/:channelId/messages/:messageId',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.messages.getMessage(
        req.params.channelId,
        req.params.messageId,
      );
      res.json({ok: true, data});
    }),
  );

  router.post(
    '/channels/:channelId/messages',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.messages.sendMessage(
        req.params.channelId,
        requireBodyObject(req) as SendMessagePayload,
      );
      res.json({ok: true, data});
    }),
  );

  router.patch(
    '/channels/:channelId/messages/:messageId',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.messages.editMessage(
        req.params.channelId,
        req.params.messageId,
        requireBodyObject(req) as SendMessagePayload,
      );
      res.json({ok: true, data});
    }),
  );

  router.delete(
    '/channels/:channelId/messages/:messageId',
    withDiscordErrorHandling(async (req, res) => {
      await api.messages.deleteMessage(
        req.params.channelId,
        req.params.messageId,
        auditReason(req),
      );
      res.json({ok: true, data: null});
    }),
  );

  router.post(
    '/channels/:channelId/messages/bulk-delete',
    withDiscordErrorHandling(async (req, res) => {
      const body = requireBodyObject(req);
      if (!Array.isArray(body.messages)) {
        throw new DiscordApiError('Body field "messages" must be an array.', 400);
      }
      await api.messages.bulkDeleteMessages(
        req.params.channelId,
        body.messages as string[],
        auditReason(req),
      );
      res.json({ok: true, data: null});
    }),
  );

  router.put(
    '/channels/:channelId/pins/:messageId',
    withDiscordErrorHandling(async (req, res) => {
      await api.messages.pinMessage(
        req.params.channelId,
        req.params.messageId,
        auditReason(req),
      );
      res.json({ok: true, data: null});
    }),
  );

  router.delete(
    '/channels/:channelId/pins/:messageId',
    withDiscordErrorHandling(async (req, res) => {
      await api.messages.unpinMessage(
        req.params.channelId,
        req.params.messageId,
        auditReason(req),
      );
      res.json({ok: true, data: null});
    }),
  );

  router.put(
    '/channels/:channelId/messages/:messageId/reactions/:emoji',
    withDiscordErrorHandling(async (req, res) => {
      await api.messages.addReaction(
        req.params.channelId,
        req.params.messageId,
        req.params.emoji,
      );
      res.json({ok: true, data: null});
    }),
  );

  router.delete(
    '/channels/:channelId/messages/:messageId/reactions/:emoji',
    withDiscordErrorHandling(async (req, res) => {
      await api.messages.removeReaction(
        req.params.channelId,
        req.params.messageId,
        req.params.emoji,
        queryString(req, 'userId'),
      );
      res.json({ok: true, data: null});
    }),
  );
}
