import type {Router} from 'express';
import type {DiscordApi} from './api.ts';
import type {
  ChannelPermissionPayload,
  ModifyChannelPayload,
  StartThreadPayload,
} from './channelsApi.ts';
import {
  auditReason,
  queryNumber,
  queryString,
  requireBodyObject,
  withDiscordErrorHandling,
} from './httpHelpers.ts';

export function mountChannelRoutes(router: Router, api: DiscordApi): void {
  router.get('/health', (_req, res) => {
    res.json({ok: true, data: api.rest.getConfigStatus()});
  });

  router.get(
    '/channels/:channelId',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.channels.getChannel(req.params.channelId);
      res.json({ok: true, data});
    }),
  );

  router.patch(
    '/channels/:channelId',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.channels.updateChannel(
        req.params.channelId,
        requireBodyObject(req) as ModifyChannelPayload,
        auditReason(req),
      );
      res.json({ok: true, data});
    }),
  );

  router.delete(
    '/channels/:channelId',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.channels.deleteChannel(
        req.params.channelId,
        auditReason(req),
      );
      res.json({ok: true, data});
    }),
  );

  router.post(
    '/channels/:channelId/typing',
    withDiscordErrorHandling(async (req, res) => {
      await api.channels.triggerTyping(req.params.channelId);
      res.json({ok: true, data: null});
    }),
  );

  router.put(
    '/channels/:channelId/permissions/:overwriteId',
    withDiscordErrorHandling(async (req, res) => {
      await api.channels.setPermission(
        req.params.channelId,
        req.params.overwriteId,
        requireBodyObject(req) as unknown as ChannelPermissionPayload,
        auditReason(req),
      );
      res.json({ok: true, data: null});
    }),
  );

  router.delete(
    '/channels/:channelId/permissions/:overwriteId',
    withDiscordErrorHandling(async (req, res) => {
      await api.channels.deletePermission(
        req.params.channelId,
        req.params.overwriteId,
        auditReason(req),
      );
      res.json({ok: true, data: null});
    }),
  );

  router.post(
    '/channels/:channelId/threads',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.channels.startThread(
        req.params.channelId,
        requireBodyObject(req) as unknown as StartThreadPayload,
        auditReason(req),
      );
      res.json({ok: true, data});
    }),
  );

  router.post(
    '/channels/:channelId/messages/:messageId/threads',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.channels.startThreadFromMessage(
        req.params.channelId,
        req.params.messageId,
        requireBodyObject(req) as unknown as StartThreadPayload,
        auditReason(req),
      );
      res.json({ok: true, data});
    }),
  );

  router.get(
    '/channels/:channelId/threads/archived',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.channels.listArchivedPublicThreads(
        req.params.channelId,
        {before: queryString(req, 'before'), limit: queryNumber(req, 'limit')},
      );
      res.json({ok: true, data});
    }),
  );

  router.put(
    '/threads/:threadId/join',
    withDiscordErrorHandling(async (req, res) => {
      await api.channels.joinThread(req.params.threadId);
      res.json({ok: true, data: null});
    }),
  );

  router.delete(
    '/threads/:threadId/leave',
    withDiscordErrorHandling(async (req, res) => {
      await api.channels.leaveThread(req.params.threadId);
      res.json({ok: true, data: null});
    }),
  );
}
