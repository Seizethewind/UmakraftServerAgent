import type {DiscordApi} from './api.ts';
import {
  BASE_GATEWAY_INTENTS,
  buildIdentifyPayload,
  createBoundedIdTracker,
  extractDiscordInboundEvent,
  FULL_GATEWAY_INTENTS,
  resolveGatewaySocketUrl,
  type DiscordGateway,
  type DiscordGatewayMessageData,
  type DiscordGatewayPayload,
  type DiscordGatewayStatus,
} from './gatewayHelpers.ts';
import type {DiscordAdapter, DiscordConfig} from './types.ts';

export type {DiscordGateway, DiscordGatewayStatus};

export function createDiscordGateway(
  config: DiscordConfig,
  api: DiscordApi,
  adapter: DiscordAdapter,
  claimMessage?: (messageId: string) => Promise<boolean>,
): DiscordGateway {
  let running = false;
  let connected = false;
  let connecting = false;
  let socket: WebSocket | null = null;
  const trackMessageId = createBoundedIdTracker(500);
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let sequence: number | null = null;
  let sessionId = '';
  let resumeUrl = '';
  let botUserId = '';
  let botUsername = '';
  let intents = FULL_GATEWAY_INTENTS;
  let processedCount = 0;
  let reconnectCount = 0;
  let lastError: string | undefined;

  function clearTimers() {
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    if (reconnectTimer) clearTimeout(reconnectTimer);
    heartbeatTimer = null;
    reconnectTimer = null;
  }

  function sendPayload(payload: Record<string, unknown>) {
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(payload));
    }
  }

  function startHeartbeat(intervalMs: number) {
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    heartbeatTimer = setInterval(() => {
      sendPayload({op: 1, d: sequence});
    }, Math.max(5000, intervalMs));
  }

  function identifyOrResume(token: string) {
    sendPayload(buildIdentifyPayload({token, intents, sessionId, resumeUrl, sequence}));
  }

  async function handleMessageEvent(raw: DiscordGatewayMessageData) {
    const inbound = extractDiscordInboundEvent(raw, botUserId);
    if (!inbound || !trackMessageId(inbound.messageId)) return;
    if (claimMessage && !(await claimMessage(inbound.messageId))) return;
    try {
      const reply = await adapter.handleEvent(inbound);
      if (reply.content.trim()) await adapter.sendOutbound(reply);
      processedCount += 1;
    } catch (error) {
      lastError = error instanceof Error ? error.message : 'Discord reply failed.';
    }
  }

  function scheduleReconnect(delayMs = 3000) {
    if (!running || reconnectTimer) return;
    reconnectCount += 1;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      void connectSocket();
    }, delayMs);
  }

  async function connectSocket() {
    if (!running || connecting) return;
    if (socket && socket.readyState <= WebSocket.OPEN) return;
    connecting = true;
    try {
      const token = process.env[config.botTokenEnvVar]?.trim();
      if (!token) {
        lastError = `Missing ${config.botTokenEnvVar}.`;
        running = false;
        return;
      }
      const wsUrl = resumeUrl || (await resolveGatewaySocketUrl(api));
      if (!running) return;
      const ws = new WebSocket(wsUrl);
      socket = ws;

    ws.addEventListener('message', (event) => {
      const payload = JSON.parse(String(event.data)) as DiscordGatewayPayload;
      if (typeof payload.s === 'number') sequence = payload.s;
      if (payload.op === 10) {
        const hello = payload.d as {heartbeat_interval?: number};
        startHeartbeat(hello?.heartbeat_interval ?? 41250);
        identifyOrResume(token);
      } else if (payload.op === 7 || payload.op === 9) {
        if (payload.op === 9) {
          sessionId = '';
          resumeUrl = '';
        }
        ws.close(4000, 'Resetting session');
      } else if (payload.op === 0 && payload.t === 'READY') {
        const ready = payload.d as {session_id?: string; resume_gateway_url?: string; user?: {id?: string; username?: string}};
        sessionId = ready.session_id ?? '';
        resumeUrl = ready.resume_gateway_url ? `${ready.resume_gateway_url.replace(/\/+$/, '')}/?v=10&encoding=json` : '';
        botUserId = ready.user?.id ?? '';
        botUsername = ready.user?.username ?? '';
        connected = true;
        lastError = undefined;
      } else if (payload.op === 0 && payload.t === 'MESSAGE_CREATE') {
        void handleMessageEvent(payload.d as DiscordGatewayMessageData);
      }
    });

    ws.addEventListener('close', (event) => {
      connected = false;
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      heartbeatTimer = null;
      if (socket === ws) socket = null;
      if (event.code === 4014 && intents === FULL_GATEWAY_INTENTS) {
        intents = BASE_GATEWAY_INTENTS;
        sessionId = '';
        resumeUrl = '';
        lastError = 'Message Content Intent disabled in Discord Portal; using mention/DM mode.';
        scheduleReconnect(1000);
        return;
      }
      if (event.code === 4004) {
        lastError = 'Discord bot token rejected by Gateway.';
        running = false;
        return;
      }
      scheduleReconnect(3500);
    });

    ws.addEventListener('error', () => {
      lastError = 'Discord Gateway WebSocket error.';
    });
    } finally {
      connecting = false;
    }
  }

  return {
    start() {
      if (!running) {
        running = true;
        lastError = undefined;
        void connectSocket();
      }
      return this.getStatus();
    },
    stop() {
      running = false;
      connected = false;
      clearTimers();
      if (socket) {
        socket.close(1000, 'Gateway stopped');
        socket = null;
      }
      return this.getStatus();
    },
    getStatus(): DiscordGatewayStatus {
      return {
        running,
        connected,
        botUserId: botUserId || undefined,
        botUsername: botUsername || undefined,
        processedCount,
        reconnectCount,
        lastError,
      };
    },
  };
}
