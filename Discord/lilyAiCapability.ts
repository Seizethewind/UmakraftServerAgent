import type {CapabilityInvocation} from '../LilyAi/types.ts';
import type {DiscordApi} from './api.ts';
import type {SendMessagePayload} from './messagesApi.ts';
import {DiscordApiError} from './restClient.ts';

function requireString(
  input: Record<string, unknown>,
  key: string,
): string {
  const value = input[key];
  if (typeof value !== 'string' || !value.trim()) {
    throw new DiscordApiError(
      `Discord capability requires string field "${key}".`,
      400,
    );
  }
  return value.trim();
}

export function createDiscordCapabilityHandler(api: DiscordApi) {
  return async (invocation: CapabilityInvocation): Promise<unknown> => {
    const {target, input, source} = invocation;
    const channelId =
      typeof input.channelId === 'string' && input.channelId.trim()
        ? input.channelId.trim()
        : source.conversationId;

    switch (target) {
      case 'channels.get':
        return api.channels.getChannel(channelId);
      case 'channels.typing':
        return api.channels.triggerTyping(channelId);
      case 'messages.list':
        return api.messages.listMessages(channelId);
      case 'messages.send':
        return api.messages.sendMessage(
          channelId,
          (input.payload as SendMessagePayload | undefined) ?? {
            content: requireString(input, 'content'),
          },
        );
      case 'messages.react':
        return api.messages.addReaction(
          channelId,
          requireString(input, 'messageId'),
          requireString(input, 'emoji'),
        );
      case 'commands.listGlobal':
        return api.commands.listGlobalCommands(
          typeof input.applicationId === 'string' ? input.applicationId : undefined,
        );
      case 'guilds.get':
        return api.guilds.getGuild(requireString(input, 'guildId'));
      case 'guilds.listChannels':
        return api.guilds.listGuildChannels(requireString(input, 'guildId'));
      case 'guilds.listMembers':
        return api.guilds.listMembers(requireString(input, 'guildId'));
      default:
        throw new DiscordApiError(
          `Unsupported Discord capability target "${target}".`,
          400,
        );
    }
  };
}
