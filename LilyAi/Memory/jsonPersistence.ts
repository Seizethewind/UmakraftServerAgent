import fs from 'node:fs';
import path from 'node:path';

export interface ConfinedJsonStore<T> {
  load: () => T;
  save: (data: T) => void;
}

export function createConfinedJsonStore<T>(
  baseDir: string,
  fileName: string,
  fallback: () => T,
): ConfinedJsonStore<T> {
  const resolvedBase = path.resolve(baseDir);
  const safeFile = path.basename(fileName);
  const resolvedTarget = path.resolve(resolvedBase, safeFile);

  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('JSON persistence path escapes base storage directory.');
  }

  function load(): T {
    try {
      if (!fs.existsSync(resolvedTarget)) {
        return fallback();
      }
      const raw = fs.readFileSync(resolvedTarget, 'utf8');
      return JSON.parse(raw) as T;
    } catch {
      return fallback();
    }
  }

  function save(data: T): void {
    fs.mkdirSync(resolvedBase, {recursive: true});
    fs.writeFileSync(resolvedTarget, JSON.stringify(data, null, 2), 'utf8');
  }

  return {load, save};
}
