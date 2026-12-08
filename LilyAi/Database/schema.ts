import {
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  vector,
} from 'drizzle-orm/pg-core';

export const memoryTurns = pgTable('memory_turns', {
  id: serial('id').primaryKey(),
  channel: text('channel').notNull(),
  conversationId: text('conversation_id').notNull(),
  senderId: text('sender_id').notNull(),
  userText: text('user_text').notNull(),
  replyText: text('reply_text').notNull(),
  topic: text('topic').notNull(),
  timestamp: text('timestamp').notNull(),
});

export const memoryFacts = pgTable('memory_facts', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  embedding: vector('embedding', {dimensions: 1536}),
  updatedAt: text('updated_at').notNull(),
});

export const dialogueStates = pgTable('dialogue_states', {
  conversationId: text('conversation_id').primaryKey(),
  activeTopic: text('active_topic'),
  topicHistory: jsonb('topic_history').$type<string[]>().notNull(),
  previousIntent: text('previous_intent'),
  phase: text('phase').notNull(),
  speechAct: text('speech_act').notNull(),
  emotion: text('emotion').notNull(),
  activeStyle: text('active_style').notNull(),
  turnCount: integer('turn_count').notNull(),
  lastFollowUpQuestion: text('last_follow_up_question'),
  updatedAt: text('updated_at').notNull(),
});

export const knowledgeEntries = pgTable('knowledge_entries', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  tags: jsonb('tags').$type<string[]>().notNull(),
  source: text('source').notNull(),
  embedding: vector('embedding', {dimensions: 1536}),
  updatedAt: text('updated_at').notNull(),
});

export const learningPreferences = pgTable('learning_preferences', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const feedbackEntries = pgTable('feedback_entries', {
  id: text('id').primaryKey(),
  signal: text('signal').notNull(),
  note: text('note').notNull(),
  profileId: text('profile_id').notNull(),
  topic: text('topic').notNull(),
  senderId: text('sender_id').notNull(),
  timestamp: text('timestamp').notNull(),
});

export const conversationEvaluations = pgTable('conversation_evaluations', {
  id: text('id').primaryKey(),
  conversationId: text('conversation_id').notNull(),
  profileId: text('profile_id').notNull(),
  providerId: text('provider_id').notNull(),
  topic: text('topic').notNull(),
  style: text('style').notNull(),
  evaluation: jsonb('evaluation').$type<Record<string, unknown>>().notNull(),
  timestamp: text('timestamp').notNull(),
});

export const tasks = pgTable('tasks', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  status: text('status').notNull(),
  channel: text('channel').notNull(),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const personalityProfiles = pgTable('personality_profiles', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  roleTitle: text('role_title').notNull(),
  tone: text('tone').notNull(),
  greeting: text('greeting').notNull(),
  signOff: text('sign_off').notNull(),
  traits: jsonb('traits').$type<string[]>().notNull(),
  behaviorRules: jsonb('behavior_rules').$type<string[]>().notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const systemSettings = pgTable('system_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').$type<unknown>().notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const mcpServers = pgTable('mcp_servers', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  transport: text('transport').notNull(),
  endpoint: text('endpoint').notNull(),
  encryptedAuth: text('encrypted_auth').notNull(),
  defaultHeaders: jsonb('default_headers').$type<Record<string, string> | null>(),
  timeoutMs: integer('timeout_ms'),
  updatedAt: text('updated_at').notNull(),
});

export const modelUsageLogs = pgTable('model_usage_logs', {
  id: text('id').primaryKey(),
  channel: text('channel').notNull(),
  providerId: text('provider_id').notNull(),
  modelName: text('model_name').notNull(),
  promptTokens: integer('prompt_tokens').notNull(),
  completionTokens: integer('completion_tokens').notNull(),
  latencyMs: integer('latency_ms').notNull(),
  timestamp: text('timestamp').notNull(),
});
