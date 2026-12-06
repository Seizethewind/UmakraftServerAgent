import {Router} from 'express';
import type {AgentCore} from './AgentCore/index.ts';
import {getBodyObject, mountLilyAiStateRoutes} from './httpStateRoutes.ts';
import type {MemoryStore} from './Memory/index.ts';
import type {PersonalityManager} from './Personality/index.ts';
import type {RoleManager} from './Role/index.ts';
import type {TaskManager} from './Task/index.ts';
import type {TopicClassifier} from './Topic/index.ts';
import type {ChannelName, LilyAiRouter} from './types.ts';

export interface LilyAiHttpDeps {
  agent: AgentCore;
  router: LilyAiRouter;
  roles: RoleManager;
  topics: TopicClassifier;
  memory: MemoryStore;
  personality: PersonalityManager;
  tasks: TaskManager;
}

const VALID_CHANNELS = new Set<ChannelName>(['discord', 'telegram', 'http']);

export function createLilyAiExpressRouter(deps: LilyAiHttpDeps): Router {
  const http = Router();
  const {agent, router, roles, topics, memory, personality, tasks} = deps;

  http.get('/status', (_req, res) => {
    res.json({
      ok: true,
      data: {
        personality: personality.getProfile(),
        routesCount: router.listRoutes().length,
        rolesCount: roles.listRoles().length,
        topicsCount: topics.listTopics().length,
        memory: memory.getStats(),
        tasks: tasks.getStats(),
      },
    });
  });

  http.post('/process', async (req, res) => {
    const body = getBodyObject(req, res);
    if (!body) return;
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text) {
      res.status(400).json({ok: false, error: 'Field "text" is required.'});
      return;
    }

    const channelRaw = body.channel as ChannelName | undefined;
    const channel: ChannelName =
      channelRaw && VALID_CHANNELS.has(channelRaw) ? channelRaw : 'http';
    const senderId =
      typeof body.senderId === 'string' && body.senderId.trim()
        ? body.senderId.trim()
        : 'http-user';
    const conversationId =
      typeof body.conversationId === 'string' && body.conversationId.trim()
        ? body.conversationId.trim()
        : 'http-default';

    const result = await agent.processMessage({
      id: `http-${Date.now()}`,
      channel,
      senderId,
      conversationId,
      text,
      timestamp: new Date().toISOString(),
    });
    res.json({ok: true, data: result});
  });

  mountLilyAiStateRoutes(http, {memory, personality, tasks});

  http.get('/roles', (_req, res) => {
    res.json({ok: true, data: roles.listRoles()});
  });

  http.get('/topics', (_req, res) => {
    res.json({ok: true, data: topics.listTopics()});
  });

  http.get('/routes', (_req, res) => {
    res.json({ok: true, data: router.listRoutes()});
  });

  return http;
}
