import type {TelegramApi} from './api.ts';
import type {TelegramRawUpdate} from './restTypes.ts';

export interface TelegramPollerStatus {
  running: boolean;
  offset: number;
  processedCount: number;
  lastError?: string;
}

export interface TelegramPoller {
  start: () => TelegramPollerStatus;
  stop: () => TelegramPollerStatus;
  getStatus: () => TelegramPollerStatus;
}

export function createTelegramPoller(
  api: TelegramApi,
  processUpdate: (update: TelegramRawUpdate) => Promise<unknown>,
  pollTimeoutSeconds = 20,
): TelegramPoller {
  let running = false;
  let offset = 0;
  let processedCount = 0;
  let lastError: string | undefined;

  async function loop(): Promise<void> {
    while (running) {
      try {
        const updates = await api.updates.getUpdates({
          offset,
          timeout: pollTimeoutSeconds,
          allowed_updates: ['message', 'edited_message', 'callback_query'],
        });

        lastError = undefined;
        for (const update of updates) {
          offset = Math.max(offset, update.update_id + 1);
          await processUpdate(update);
          processedCount += 1;
        }
      } catch (error) {
        lastError =
          error instanceof Error ? error.message : 'Telegram polling error.';
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }
  }

  function start(): TelegramPollerStatus {
    if (!running) {
      running = true;
      lastError = undefined;
      void loop();
    }
    return getStatus();
  }

  function stop(): TelegramPollerStatus {
    running = false;
    return getStatus();
  }

  function getStatus(): TelegramPollerStatus {
    return {
      running,
      offset,
      processedCount,
      lastError,
    };
  }

  return {
    start,
    stop,
    getStatus,
  };
}
