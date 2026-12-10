import type {Router} from 'express';
import type {McpSecretSyncer} from '../Mcp/index.ts';
import type {ToolRegistry} from '../Tools/index.ts';
import {getBodyObject} from './httpStateRoutes.ts';
import {
  lookupTrainerProfileFromMcp,
  type RosterStore,
  type RosterSyncService,
} from './Roster/index.ts';

export interface LilyAiRosterRouteDeps {
  roster?: RosterStore;
  rosterSync?: RosterSyncService;
  mcpSync?: McpSecretSyncer;
  tools?: ToolRegistry;
}

export function mountLilyAiRosterRoutes(
  http: Router,
  deps: LilyAiRosterRouteDeps,
): void {
  const {roster, rosterSync, mcpSync, tools} = deps;
  if (!roster) return;

  http.get('/roster', (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q : undefined;
    const rawFilter = typeof req.query.filter === 'string' ? req.query.filter : 'all';
    const filter =
      rawFilter === 'linked' || rawFilter === 'unlinked' ? rawFilter : 'all';
    const members = roster.searchMembers(query, filter);
    res.json({
      ok: true,
      data: {
        members,
        stats: roster.getStats(),
        syncReport: rosterSync?.getStatus() ?? roster.getSyncReport(),
      },
    });
  });

  http.post('/roster', async (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    const discordUserId =
      typeof body.discordUserId === 'string' ? body.discordUserId.trim() : '';
    if (!discordUserId) {
      res.status(400).json({ok: false, error: 'Field "discordUserId" is required.'});
      return;
    }

    const discordUsername =
      typeof body.discordUsername === 'string' ? body.discordUsername.trim() : undefined;
    const trainerId =
      body.trainerId === null
        ? null
        : typeof body.trainerId === 'string'
          ? body.trainerId.trim() || null
          : undefined;
    let ingameName =
      body.ingameName === null
        ? null
        : typeof body.ingameName === 'string'
          ? body.ingameName.trim() || null
          : undefined;

    if (trainerId && ingameName === undefined) {
      const hit = await lookupTrainerProfileFromMcp({mcpSync, tools, trainerId});
      if (hit.ingameName) ingameName = hit.ingameName;
    }

    try {
      const entry = roster.upsertMember({
        discordUserId,
        discordUsername,
        trainerId,
        ingameName,
        linkSource: 'admin',
      });
      res.json({ok: true, data: {entry, stats: roster.getStats()}});
    } catch (error) {
      res.status(400).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Unable to save member.',
      });
    }
  });

  http.patch('/roster/:discordUserId', async (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    const discordUserId = req.params.discordUserId?.trim() ?? '';
    if (!discordUserId) {
      res.status(400).json({ok: false, error: 'Missing discordUserId parameter.'});
      return;
    }

    const trainerId =
      body.trainerId === null
        ? null
        : typeof body.trainerId === 'string'
          ? body.trainerId.trim() || null
          : undefined;
    let ingameName =
      body.ingameName === null
        ? null
        : typeof body.ingameName === 'string'
          ? body.ingameName.trim() || null
          : undefined;
    if (trainerId && ingameName === undefined && !roster.getMember(discordUserId)?.ingameName) {
      const hit = await lookupTrainerProfileFromMcp({mcpSync, tools, trainerId});
      if (hit.ingameName) ingameName = hit.ingameName;
    }

    try {
      const entry = roster.upsertMember({
        discordUserId,
        discordUsername:
          typeof body.discordUsername === 'string' ? body.discordUsername : undefined,
        trainerId,
        ingameName,
        linkSource: 'admin',
      });
      res.json({ok: true, data: {entry, stats: roster.getStats()}});
    } catch (error) {
      res.status(400).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Unable to update member.',
      });
    }
  });

  http.delete('/roster/:discordUserId', (req, res) => {
    const id = req.params.discordUserId?.trim() ?? '';
    const removed = roster.removeMember(id);
    if (!removed) {
      res.status(404).json({ok: false, error: `Member "${id}" not found.`});
      return;
    }
    res.json({ok: true, data: {removed: true, stats: roster.getStats()}});
  });

  http.post('/roster/sync', async (_req, res) => {
    if (!rosterSync) {
      res.status(503).json({ok: false, error: 'Roster sync service is unavailable.'});
      return;
    }
    try {
      const syncReport = await rosterSync.syncNow();
      res.json({
        ok: true,
        data: {
          members: roster.listMembers(),
          stats: roster.getStats(),
          syncReport,
        },
      });
    } catch (error) {
      res.status(500).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Roster sync failed.',
      });
    }
  });
}
