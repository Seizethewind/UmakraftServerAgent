import {isTelegramUserAllowed} from './accessControl.ts';
import type {TelegramApi} from './api.ts';
import {buildMobileControlKeyboard} from './commandsApi.ts';
import type {TelegramRawUpdate} from './restTypes.ts';
import type {TelegramAdapter, TelegramUpdateEvent} from './types.ts';

export interface ProcessedUpdateResult {
  accepted: boolean;
  reason?: string;
  updateId: number;
  replied?: boolean;
}

function formatTelegramUserName(user?: {
  first_name?: string;
  last_name?: string;
  username?: string;
}): string | undefined {
  if (!user) return undefined;
  const full = [user.first_name?.trim(), user.last_name?.trim()]
    .filter(Boolean)
    .join(' ');
  return full || user.username?.trim() || undefined;
}

function toUpdateEvent(raw: TelegramRawUpdate): {
  event: TelegramUpdateEvent | null;
  callbackQueryId?: string;
} {
  if (raw.callback_query?.message && raw.callback_query.data) {
    return {
      callbackQueryId: raw.callback_query.id,
      event: {
        updateId: raw.update_id,
        messageId: raw.callback_query.message.message_id,
        chatId: String(raw.callback_query.message.chat.id),
        fromUserId: String(raw.callback_query.from.id),
        fromName: formatTelegramUserName(raw.callback_query.from),
        text: raw.callback_query.data,
        dateIso: new Date(raw.callback_query.message.date * 1000).toISOString(),
      },
    };
  }

  const msg = raw.message ?? raw.edited_message;
  if (!msg || !msg.from || typeof msg.text !== 'string') {
    return {event: null};
  }

  return {
    event: {
      updateId: raw.update_id,
      messageId: msg.message_id,
      chatId: String(msg.chat.id),
      fromUserId: String(msg.from.id),
      fromName: formatTelegramUserName(msg.from),
      text: msg.text,
      dateIso: new Date(msg.date * 1000).toISOString(),
    },
  };
}

export function createTelegramUpdateProcessor(
  api: TelegramApi,
  adapter: TelegramAdapter,
  claimUpdate?: (updateId: number) => Promise<boolean>,
) {
  return async (raw: TelegramRawUpdate): Promise<ProcessedUpdateResult> => {
    const {event, callbackQueryId} = toUpdateEvent(raw);
    if (!event) {
      return {
        accepted: false,
        reason: 'UNSUPPORTED_UPDATE',
        updateId: raw.update_id,
      };
    }

    const allowed = isTelegramUserAllowed(
      event.fromUserId,
      adapter.config.allowedUserIdsEnvVar,
    );
    if (!allowed) {
      if (callbackQueryId) {
        await api.commands
          .answerCallbackQuery({
            callback_query_id: callbackQueryId,
            text: 'Unauthorized mobile user.',
            show_alert: true,
          })
          .catch(() => undefined);
      }
      return {
        accepted: false,
        reason: 'UNAUTHORIZED_USER',
        updateId: raw.update_id,
      };
    }

    if (callbackQueryId) {
      await api.commands
        .answerCallbackQuery({callback_query_id: callbackQueryId})
        .catch(() => undefined);
    }

    if (claimUpdate && !(await claimUpdate(raw.update_id))) {
      return {accepted: true, reason: 'DUPLICATE_UPDATE', updateId: raw.update_id};
    }

    const outbound = await adapter.handleUpdate(event);
    const trimmed = event.text.trim().toLowerCase();
    const attachMenu = trimmed === '/start' || trimmed === '/menu';

    await api.messages.sendMessage(outbound.chatId, {
      text: outbound.text,
      reply_to_message_id: outbound.replyToMessageId,
      reply_markup: attachMenu ? buildMobileControlKeyboard() : undefined,
    });

    return {
      accepted: true,
      updateId: raw.update_id,
      replied: true,
    };
  };
}
