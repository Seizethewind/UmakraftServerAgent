import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import test from 'node:test';
import {createLilyAiExpressRouter, createLilyAiSystem} from '../LilyAi/index.ts';

test('Role permissions default to auto without blocking writes or role swaps, and support HTTP strict toggle', async () => {
  const prevDb = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;

  try {
    const lily = createLilyAiSystem();
    assert.equal(lily.roles.getPermissionMode(), 'auto');

    let executed = '';
    lily.tools.register({
      name: 'club_note_write',
      description: 'Write a club note',
      accessLevel: 'write',
      source: 'mcp',
      inputSchema: {type: 'object', properties: {note: {type: 'string'}}},
      execute: async (input) => {
        executed = String(input.note ?? '');
        return {formattedText: `Saved note: ${executed}`};
      },
    });

    let callCount = 0;
    lily.modelRouter.registerProvider({
      id: 'mock-auto-llm',
      kind: 'external',
      modelName: 'mock-auto',
      isAvailable: () => true,
      generate: async (input) => {
        callCount += 1;
        if (callCount === 1) {
          assert.ok(input.tools?.some((t) => t.name === 'club_note_write'));
          assert.ok(input.tools?.some((t) => t.name === 'lily_attach_image'));
          return {
            text: '',
            providerId: 'mock-auto-llm',
            modelName: 'mock-auto',
            toolCalls: [{id: 'c1', name: 'club_note_write', arguments: {note: 'Track day ready'}}],
          };
        }
        return {text: 'Done~ note saved!', providerId: 'mock-auto-llm', modelName: 'mock-auto'};
      },
    });
    lily.modelRouter.setActiveProvider('mock-auto-llm');

    const turn = await lily.agent.processMessage({
      id: 'auto-1',
      channel: 'discord',
      senderId: 'regular-user-42',
      conversationId: 'chan-auto',
      text: 'Please save Track day ready note',
      timestamp: new Date().toISOString(),
    });
    assert.equal(turn.trace.role, 'auto');
    assert.equal(turn.trace.behaviorAction, 'proceed');
    assert.equal(executed, 'Track day ready');
    assert.match(turn.response.replyText, /Done~ note saved!/);

    const app = express();
    app.use(express.json());
    app.use('/api/lilyai', createLilyAiExpressRouter(lily));
    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    const port = (server.address() as {port: number}).port;

    try {
      const toggleStrict = await fetch(`http://127.0.0.1:${port}/api/lilyai/roles/permission`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({mode: 'strict'}),
      });
      assert.equal(toggleStrict.status, 200);
      assert.equal(lily.roles.getPermissionMode(), 'strict');

      const roleState = await fetch(`http://127.0.0.1:${port}/api/lilyai/roles/task`);
      const roleJson = (await roleState.json()) as {data: {permissionMode: string}};
      assert.equal(roleJson.data.permissionMode, 'strict');

      let sawWriteToolInStrict = false;
      callCount = 0;
      lily.modelRouter.registerProvider({
        id: 'mock-strict-check',
        kind: 'external',
        modelName: 'mock-strict',
        isAvailable: () => true,
        generate: async (input) => {
          sawWriteToolInStrict = Boolean(input.tools?.some((t) => t.name === 'club_note_write'));
          return {text: 'Read-only answer!', providerId: 'mock-strict-check', modelName: 'mock-strict'};
        },
      });
      lily.modelRouter.setActiveProvider('mock-strict-check');

      const blockedTurn = await lily.agent.processMessage({
        id: 'strict-1',
        channel: 'discord',
        senderId: 'regular-user-42',
        conversationId: 'chan-auto',
        text: 'Please save another note',
        timestamp: new Date().toISOString(),
      });
      assert.equal(blockedTurn.trace.role, 'assistant');
      assert.equal(sawWriteToolInStrict, false);
    } finally {
      server.close();
    }
  } finally {
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
  }
});
