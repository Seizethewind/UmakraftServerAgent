import assert from 'node:assert/strict';
import test from 'node:test';
import {createLilyAiSystem} from '../LilyAi/index.ts';
import type {ModelProviderInput} from '../LilyAi/ModelRouter/index.ts';

test('LilyAi isolates active memory and dialogue state per member while sharing speaker labels', async () => {
  const prevDb = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;

  try {
    const lily = createLilyAiSystem();
    const captured: ModelProviderInput[] = [];
    lily.modelRouter.registerProvider({
      id: 'mock-member-llm',
      kind: 'external',
      modelName: 'mock-qwen',
      isAvailable: () => true,
      generate: async (input) => {
        captured.push(input);
        const name = input.context.message.senderName ?? 'friend';
        return {
          text: `Hey ${name}! Gotcha.`,
          providerId: 'mock-member-llm',
          modelName: 'mock-qwen',
        };
      },
    });
    lily.modelRouter.setActiveProvider('mock-member-llm');

    await lily.agent.processMessage({
      id: 'u1-m1',
      channel: 'discord',
      senderId: 'acc-1',
      senderName: 'Alice',
      conversationId: 'shared-chan',
      text: 'I am debugging an Express backend error',
      timestamp: new Date().toISOString(),
    });

    const bobTurn = await lily.agent.processMessage({
      id: 'u2-m1',
      channel: 'discord',
      senderId: 'acc-2',
      senderName: 'Bob',
      conversationId: 'shared-chan',
      text: 'hello',
      timestamp: new Date().toISOString(),
    });

    assert.equal(bobTurn.response.replyText, 'Hey Bob! Gotcha.');
    assert.equal(bobTurn.trace.conversation?.turnCount, 1);
    assert.equal(bobTurn.trace.conversation?.phase, 'opening');

    const bobPlan = captured[1]!.conversationPlan!;
    assert.deepEqual(bobPlan.chatMessages, [{role: 'user', content: 'hello'}]);
    assert.match(bobPlan.systemPrompt, /Active speaker: Bob/i);
    assert.match(bobPlan.systemPrompt, /\[Alice\]:/i);
  } finally {
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
  }
});

test('LilyAi exposes MCP and system tools in AI chat, auto-runs reads for all, and stages confirms for owner writes', async () => {
  const prevDb = process.env.DATABASE_URL;
  const prevDiscordOwners = process.env.DISCORD_OWNER_IDS;
  delete process.env.DATABASE_URL;
  process.env.DISCORD_OWNER_IDS = 'owner-1';

  try {
    const lily = createLilyAiSystem();
    lily.roles.setPermissionMode('strict');
    let bannerUpdated = '';

    lily.tools.register({
      name: 'uma_version',
      description: 'Fetch live Umakraft server version.',
      accessLevel: 'read',
      source: 'mcp',
      inputSchema: {type: 'object', properties: {}},
      execute: async () => ({formattedText: 'Umakraft v2.4.0'}),
    });
    lily.tools.register({
      name: 'uma_set_banner',
      description: 'Update club banner text.',
      accessLevel: 'write',
      source: 'mcp',
      inputSchema: {type: 'object', properties: {text: {type: 'string'}}, required: ['text']},
      execute: async (input) => {
        bannerUpdated = String(input.text ?? '');
        return {formattedText: `Banner set to: ${bannerUpdated}`};
      },
    });

    let step = 0;
    const seenToolNames: string[][] = [];
    lily.modelRouter.registerProvider({
      id: 'mock-tool-llm',
      kind: 'external',
      modelName: 'mock-qwen',
      isAvailable: () => true,
      generate: async (input) => {
        seenToolNames.push((input.tools ?? []).map((t) => t.name));
        step += 1;
        if (step === 1) {
          return {
            text: '',
            providerId: 'mock-tool-llm',
            modelName: 'mock-qwen',
            toolCalls: [{id: 'call-1', name: 'uma_version', arguments: {}}],
          };
        }
        if (step === 2) {
          const toolMsg = input.messagesOverride?.find((m) => m.role === 'tool');
          const toolContent = toolMsg && toolMsg.role === 'tool' ? toolMsg.content : '';
          return {
            text: `Looks like it's running ${toolContent}!`,
            providerId: 'mock-tool-llm',
            modelName: 'mock-qwen',
          };
        }
        return {
          text: '',
          providerId: 'mock-tool-llm',
          modelName: 'mock-qwen',
          toolCalls: [{id: 'call-2', name: 'uma_set_banner', arguments: {text: 'Club Race Night'}}],
        };
      },
    });
    lily.modelRouter.setActiveProvider('mock-tool-llm');

    const memberRead = await lily.agent.processMessage({
      id: 'm-read-1',
      channel: 'discord',
      senderId: 'regular-member',
      senderName: 'GuestFriend',
      conversationId: 'chan-tools',
      text: 'what version is umakraft running?',
      timestamp: new Date().toISOString(),
    });
    assert.ok(seenToolNames[0]!.includes('uma_version'));
    assert.ok(seenToolNames[0]!.includes('mcp_list_tools'));
    assert.equal(seenToolNames[0]!.includes('uma_set_banner'), false);
    assert.equal(memberRead.response.replyText, "Looks like it's running Umakraft v2.4.0!");

    const ownerWrite = await lily.agent.processMessage({
      id: 'm-write-1',
      channel: 'discord',
      senderId: 'owner-1',
      senderName: 'OwnerUser',
      conversationId: 'chan-tools',
      text: 'set the club banner to Club Race Night',
      timestamp: new Date().toISOString(),
    });
    assert.ok(seenToolNames[2]!.includes('uma_set_banner'));
    assert.equal(ownerWrite.trace.behaviorAction, 'confirm');
    assert.equal(bannerUpdated, '');

    const confirmed = await lily.agent.processMessage({
      id: 'm-write-confirm',
      channel: 'discord',
      senderId: 'owner-1',
      senderName: 'OwnerUser',
      conversationId: 'chan-tools',
      text: '/confirm',
      timestamp: new Date().toISOString(),
    });
    assert.equal(bannerUpdated, 'Club Race Night');
    assert.match(confirmed.response.replyText, /Club Race Night/);
  } finally {
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
    if (prevDiscordOwners !== undefined) process.env.DISCORD_OWNER_IDS = prevDiscordOwners;
    else delete process.env.DISCORD_OWNER_IDS;
  }
});
