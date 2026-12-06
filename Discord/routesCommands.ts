import type {Router} from 'express';
import type {DiscordApi} from './api.ts';
import type {
  ApplicationCommandPayload,
  InteractionCallbackPayload,
} from './commandsApi.ts';
import {
  queryString,
  requireBodyObject,
  withDiscordErrorHandling,
} from './httpHelpers.ts';

export function mountCommandRoutes(router: Router, api: DiscordApi): void {
  router.get(
    '/commands',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.commands.listGlobalCommands(
        queryString(req, 'applicationId'),
      );
      res.json({ok: true, data});
    }),
  );

  router.post(
    '/commands',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.commands.createGlobalCommand(
        requireBodyObject(req) as unknown as ApplicationCommandPayload,
        queryString(req, 'applicationId'),
      );
      res.json({ok: true, data});
    }),
  );

  router.patch(
    '/commands/:commandId',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.commands.updateGlobalCommand(
        req.params.commandId,
        requireBodyObject(req) as Partial<ApplicationCommandPayload>,
        queryString(req, 'applicationId'),
      );
      res.json({ok: true, data});
    }),
  );

  router.delete(
    '/commands/:commandId',
    withDiscordErrorHandling(async (req, res) => {
      await api.commands.deleteGlobalCommand(
        req.params.commandId,
        queryString(req, 'applicationId'),
      );
      res.json({ok: true, data: null});
    }),
  );

  router.get(
    '/guilds/:guildId/commands',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.commands.listGuildCommands(
        req.params.guildId,
        queryString(req, 'applicationId'),
      );
      res.json({ok: true, data});
    }),
  );

  router.post(
    '/guilds/:guildId/commands',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.commands.createGuildCommand(
        req.params.guildId,
        requireBodyObject(req) as unknown as ApplicationCommandPayload,
        queryString(req, 'applicationId'),
      );
      res.json({ok: true, data});
    }),
  );

  router.patch(
    '/guilds/:guildId/commands/:commandId',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.commands.updateGuildCommand(
        req.params.guildId,
        req.params.commandId,
        requireBodyObject(req) as Partial<ApplicationCommandPayload>,
        queryString(req, 'applicationId'),
      );
      res.json({ok: true, data});
    }),
  );

  router.delete(
    '/guilds/:guildId/commands/:commandId',
    withDiscordErrorHandling(async (req, res) => {
      await api.commands.deleteGuildCommand(
        req.params.guildId,
        req.params.commandId,
        queryString(req, 'applicationId'),
      );
      res.json({ok: true, data: null});
    }),
  );

  router.post(
    '/interactions/:interactionId/:interactionToken/callback',
    withDiscordErrorHandling(async (req, res) => {
      await api.commands.createInteractionResponse(
        req.params.interactionId,
        req.params.interactionToken,
        requireBodyObject(req) as unknown as InteractionCallbackPayload,
      );
      res.json({ok: true, data: null});
    }),
  );

  router.post(
    '/interactions/:interactionToken/followup',
    withDiscordErrorHandling(async (req, res) => {
      const data = await api.commands.createFollowupMessage(
        req.params.interactionToken,
        requireBodyObject(req),
        queryString(req, 'applicationId'),
      );
      res.json({ok: true, data});
    }),
  );
}
