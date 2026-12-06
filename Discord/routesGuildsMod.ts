import type {Router} from 'express';
import type {DiscordApi} from './api.ts';
import type {
  CreateGuildChannelPayload,
  ModifyMemberPayload,
  RolePayload,
} from './guildsApi.ts';
import {
  auditReason,
  queryNumber,
  queryString,
  requireBodyObject,
  withDiscordErrorHandling,
} from './httpHelpers.ts';
import type {
  CreateBanPayload,
  CreateWebhookPayload,
  ExecuteWebhookPayload,
} from './webhooksModApi.ts';

export function mountGuildsAndModRoutes(router: Router, api: DiscordApi): void {
  router.get(
    '/guilds/:guildId',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.guilds.getGuild(req.params.guildId);
      res.json({ok: true, data});
    }),
  );

  router.get(
    '/guilds/:guildId/channels',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.guilds.listGuildChannels(req.params.guildId);
      res.json({ok: true, data});
    }),
  );

  router.post(
    '/guilds/:guildId/channels',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.guilds.createGuildChannel(
        req.params.guildId,
        requireBodyObject(req) as unknown as CreateGuildChannelPayload,
        auditReason(req),
      );
      res.json({ok: true, data});
    }),
  );

  router.get(
    '/guilds/:guildId/members',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.guilds.listMembers(req.params.guildId, {
        limit: queryNumber(req, 'limit'),
        after: queryString(req, 'after'),
      });
      res.json({ok: true, data});
    }),
  );

  router.patch(
    '/guilds/:guildId/members/:userId',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.guilds.modifyMember(
        req.params.guildId,
        req.params.userId,
        requireBodyObject(req) as ModifyMemberPayload,
        auditReason(req),
      );
      res.json({ok: true, data});
    }),
  );

  router.get(
    '/guilds/:guildId/roles',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.guilds.listRoles(req.params.guildId);
      res.json({ok: true, data});
    }),
  );

  router.post(
    '/guilds/:guildId/roles',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.guilds.createRole(
        req.params.guildId,
        requireBodyObject(req) as RolePayload,
        auditReason(req),
      );
      res.json({ok: true, data});
    }),
  );

  router.post(
    '/channels/:channelId/webhooks',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.moderation.createWebhook(
        req.params.channelId,
        requireBodyObject(req) as unknown as CreateWebhookPayload,
        auditReason(req),
      );
      res.json({ok: true, data});
    }),
  );

  router.post(
    '/webhooks/:webhookId/:webhookToken',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.moderation.executeWebhook(
        req.params.webhookId,
        req.params.webhookToken,
        requireBodyObject(req) as ExecuteWebhookPayload,
      );
      res.json({ok: true, data});
    }),
  );

  router.put(
    '/guilds/:guildId/bans/:userId',
    withDiscordErrorHandling(async (req, res) => {
      const body =
        req.body && typeof req.body === 'object' ? (req.body as CreateBanPayload) : {};
      await api.moderation.createBan(
        req.params.guildId,
        req.params.userId,
        body,
        auditReason(req),
      );
      res.json({ok: true, data: null});
    }),
  );

  router.delete(
    '/guilds/:guildId/bans/:userId',
    withDiscordErrorHandling(async (req, res) => {
      await api.moderation.removeBan(
        req.params.guildId,
        req.params.userId,
        auditReason(req),
      );
      res.json({ok: true, data: null});
    }),
  );

  router.get(
    '/guilds/:guildId/audit-logs',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.moderation.getAuditLogs(req.params.guildId, {
        user_id: queryString(req, 'userId'),
        action_type: queryNumber(req, 'actionType'),
        limit: queryNumber(req, 'limit'),
      });
      res.json({ok: true, data});
    }),
  );
}
