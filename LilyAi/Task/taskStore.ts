import {
  createConfinedJsonStore,
  type ConfinedJsonStore,
} from '../Memory/jsonPersistence.ts';
import type {ChannelName} from '../types.ts';

export type LilyTaskStatus = 'queued' | 'in_progress' | 'completed' | 'cancelled';

export interface LilyTask {
  id: string;
  title: string;
  status: LilyTaskStatus;
  channel: ChannelName;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTaskInput {
  title: string;
  channel?: ChannelName;
  createdBy?: string;
}

export interface TaskStoreHooks {
  onUpsert?: (task: LilyTask) => void;
  onDelete?: (taskId: string) => void;
}

export interface TaskManagerOptions {
  persistDir?: string;
  hooks?: TaskStoreHooks;
}

export interface TaskManager {
  hydrate: (loadedTasks: LilyTask[]) => void;
  createTask: (input: CreateTaskInput) => LilyTask;
  listTasks: (status?: LilyTaskStatus) => LilyTask[];
  getTask: (taskId: string) => LilyTask | undefined;
  updateTaskStatus: (taskId: string, status: LilyTaskStatus) => LilyTask | undefined;
  deleteTask: (taskId: string) => boolean;
  getStats: () => Record<LilyTaskStatus, number> & {total: number};
}

export function createTaskManager(
  options: TaskManagerOptions = {},
): TaskManager {
  const store: ConfinedJsonStore<LilyTask[]> | null = options.persistDir
    ? createConfinedJsonStore<LilyTask[]>(
        options.persistDir,
        'tasks.json',
        () => [],
      )
    : null;

  let tasks: LilyTask[] = store ? store.load() : [];
  let sequence = tasks.length + 1;

  function flush(): void {
    if (store) {
      store.save(tasks);
    }
  }

  function hydrate(loadedTasks: LilyTask[]): void {
    tasks = [...loadedTasks];
    sequence = tasks.length + 1;
  }

  function createTask(input: CreateTaskInput): LilyTask {
    const now = new Date().toISOString();
    const task: LilyTask = {
      id: `task-${sequence++}-${Date.now().toString(36)}`,
      title: input.title.trim(),
      status: 'queued',
      channel: input.channel ?? 'http',
      createdBy: input.createdBy ?? 'system',
      createdAt: now,
      updatedAt: now,
    };
    tasks.push(task);
    flush();
    options.hooks?.onUpsert?.(task);
    return task;
  }

  function listTasks(status?: LilyTaskStatus): LilyTask[] {
    if (!status) {
      return [...tasks];
    }
    return tasks.filter((t) => t.status === status);
  }

  function getTask(taskId: string): LilyTask | undefined {
    return tasks.find((t) => t.id === taskId);
  }

  function updateTaskStatus(
    taskId: string,
    status: LilyTaskStatus,
  ): LilyTask | undefined {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) {
      return undefined;
    }
    task.status = status;
    task.updatedAt = new Date().toISOString();
    flush();
    options.hooks?.onUpsert?.(task);
    return task;
  }

  function deleteTask(taskId: string): boolean {
    const before = tasks.length;
    tasks = tasks.filter((t) => t.id !== taskId);
    if (tasks.length === before) {
      return false;
    }
    flush();
    options.hooks?.onDelete?.(taskId);
    return true;
  }

  function getStats() {
    const counts = {queued: 0, in_progress: 0, completed: 0, cancelled: 0};
    for (const task of tasks) {
      counts[task.status] += 1;
    }
    return {...counts, total: tasks.length};
  }

  return {
    hydrate,
    createTask,
    listTasks,
    getTask,
    updateTaskStatus,
    deleteTask,
    getStats,
  };
}
