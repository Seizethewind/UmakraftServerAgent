import type {
  AgentProfileApiData,
  AgentProfileData,
  AiEmoteDraftItem,
  AiGeneratorStatusData,
  EmoteCategory,
  EmotePoolItem,
  EmotePoolListApiData,
} from '../types/agentProfile.ts';

export async function fetchAgentProfileSnapshot() {
  const [profRes, emoteRes, genRes] = await Promise.all([
    fetch('/api/lilyai/agent-profile'),
    fetch('/api/lilyai/agent-profile/emotes'),
    fetch('/api/lilyai/agent-profile/emotes/generate/status'),
  ]);
  const profJson = profRes.ok ? ((await profRes.json()) as {data?: AgentProfileApiData}) : null;
  const emoteJson = emoteRes.ok ? ((await emoteRes.json()) as {data?: EmotePoolListApiData}) : null;
  const genJson = genRes.ok ? ((await genRes.json()) as {data?: AiGeneratorStatusData}) : null;
  return {
    profileData: profJson?.data ?? null,
    emoteData: emoteJson?.data ?? null,
    genStatus: genJson?.data ?? null,
  };
}

export async function putAgentProfile(patch: Partial<AgentProfileData>): Promise<AgentProfileApiData> {
  const res = await fetch('/api/lilyai/agent-profile', {
    method: 'PUT',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(patch),
  });
  const json = (await res.json()) as {ok?: boolean; error?: string; data?: AgentProfileApiData};
  if (!res.ok || !json.ok || !json.data) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json.data;
}

export async function postAvatarImage(dataBase64: string, mimeType: string) {
  const res = await fetch('/api/lilyai/agent-profile/avatar', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({dataBase64, mimeType}),
  });
  const json = (await res.json()) as {
    ok?: boolean;
    error?: string;
    data?: {profile: AgentProfileData; avatarUrl: string | null};
  };
  if (!res.ok || !json.ok || !json.data) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json.data;
}

export async function postDefaultLilyAvatar(): Promise<AgentProfileApiData> {
  const res = await fetch('/api/lilyai/agent-profile/avatar/default', {method: 'POST'});
  const json = (await res.json()) as {ok?: boolean; error?: string; data?: AgentProfileApiData};
  if (!res.ok || !json.ok || !json.data) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json.data;
}

export async function deleteAvatarToSvg(): Promise<{profile: AgentProfileData; avatarUrl: null}> {
  const res = await fetch('/api/lilyai/agent-profile/avatar', {method: 'DELETE'});
  const json = (await res.json()) as {
    ok?: boolean;
    error?: string;
    data?: {profile: AgentProfileData; avatarUrl: null};
  };
  if (!res.ok || !json.ok || !json.data) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json.data;
}

export async function postEmoteItem(payload: {
  emotion: EmoteCategory;
  label: string;
  dataBase64: string;
  mimeType: string;
  source?: 'upload' | 'ai';
}): Promise<EmotePoolItem & {countsByEmotion: Record<EmoteCategory, number>}> {
  const res = await fetch('/api/lilyai/agent-profile/emotes', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(payload),
  });
  const json = (await res.json()) as {
    ok?: boolean;
    error?: string;
    data?: EmotePoolItem & {countsByEmotion: Record<EmoteCategory, number>};
  };
  if (!res.ok || !json.ok || !json.data) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json.data;
}

export async function deleteEmoteItem(id: string): Promise<Record<EmoteCategory, number> | null> {
  const res = await fetch(`/api/lilyai/agent-profile/emotes/${encodeURIComponent(id)}`, {method: 'DELETE'});
  const json = (await res.json()) as {
    ok?: boolean;
    error?: string;
    data?: {countsByEmotion: Record<EmoteCategory, number>};
  };
  if (!res.ok || !json.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json.data?.countsByEmotion ?? null;
}

export async function postGenerateEmotePreviews(body: {
  emotion?: EmoteCategory;
  emotions?: EmoteCategory[];
  count?: number;
  customCue?: string;
  modelOverride?: string;
}): Promise<{
  drafts: AiEmoteDraftItem[];
  failures: Array<{emotion: EmoteCategory; error: string}>;
}> {
  const res = await fetch('/api/lilyai/agent-profile/emotes/generate', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as {
    ok?: boolean;
    error?: string;
    data?: {drafts?: AiEmoteDraftItem[]; failures?: Array<{emotion: EmoteCategory; error: string}>};
  };
  if (!res.ok || !json.ok || !json.data) throw new Error(json.error ?? `HTTP ${res.status}`);
  return {
    drafts: json.data.drafts ?? [],
    failures: json.data.failures ?? [],
  };
}
