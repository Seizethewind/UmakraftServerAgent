import {createConfinedJsonStore} from '../Memory/jsonPersistence.ts';
import type {CodingTaskSession, CodingTaskSessionStore} from './resilienceTypes.ts';

const MAX_SESSIONS = 100;
const MAX_REPO_MAP_CHARS = 4_000;
const MAX_FILES = 40;
const MAX_NOTES = 15;

export function createCodingTaskSessionStore(
  persistDir?: string,
): CodingTaskSessionStore {
  const fileStore = persistDir
    ? createConfinedJsonStore<CodingTaskSession[]>(
        persistDir,
        'coding-sessions.json',
        () => [],
      )
    : null;

  let sessions: CodingTaskSession[] = fileStore ? fileStore.load() : [];

  function save(): void {
    if (sessions.length > MAX_SESSIONS) {
      sessions = [...sessions]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, MAX_SESSIONS);
    }
    fileStore?.save(sessions);
  }

  return {
    get(keyId, taskId) {
      return sessions.find((s) => s.keyId === keyId && s.taskId === taskId);
    },
    upsert(input) {
      const keyId = input.keyId.trim();
      const taskId = input.taskId.trim().slice(0, 128);
      const now = new Date().toISOString();
      const idx = sessions.findIndex((s) => s.keyId === keyId && s.taskId === taskId);
      const prev: CodingTaskSession =
        idx >= 0
          ? sessions[idx]
          : {taskId, keyId, repoMap: '', modifiedFiles: [], notes: [], updatedAt: now};

      const repoMap =
        typeof input.repoMap === 'string' && input.repoMap.trim()
          ? input.repoMap.trim().slice(0, MAX_REPO_MAP_CHARS)
          : prev.repoMap;

      const fileSet = new Set(prev.modifiedFiles);
      for (const file of input.addFiles ?? []) {
        const clean = file.trim().slice(0, 220);
        if (clean) fileSet.add(clean);
      }
      const modifiedFiles = Array.from(fileSet).slice(-MAX_FILES);

      const notes = [...prev.notes];
      const nextNote = input.addNote?.trim().slice(0, 260);
      if (nextNote && notes[notes.length - 1] !== nextNote) {
        notes.push(nextNote);
      }

      const next: CodingTaskSession = {
        taskId,
        keyId,
        repoMap,
        modifiedFiles,
        notes: notes.slice(-MAX_NOTES),
        updatedAt: now,
      };
      if (idx >= 0) sessions[idx] = next;
      else sessions.unshift(next);
      save();
      return next;
    },
    listByKey(keyId) {
      return sessions
        .filter((s) => s.keyId === keyId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
  };
}
