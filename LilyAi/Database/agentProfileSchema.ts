import {integer, jsonb, pgTable, text} from 'drizzle-orm/pg-core';
import type {SpeakingVoiceConfig} from '../AgentProfile/index.ts';

export const agentProfileTable = pgTable('agent_profile', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  roleTitle: text('role_title').notNull(),
  bio: text('bio').notNull(),
  appearanceLock: text('appearance_lock').notNull().default(''),
  tone: text('tone').notNull(),
  traits: jsonb('traits').$type<string[]>().notNull(),
  doRules: jsonb('do_rules').$type<string[]>().notNull(),
  dontRules: jsonb('dont_rules').$type<string[]>().notNull(),
  instructions: text('instructions').notNull(),
  speakingVoice: jsonb('speaking_voice').$type<SpeakingVoiceConfig>(),
  avatarMediaId: text('avatar_media_id'),
  avatarMode: text('avatar_mode').notNull().default('default'),
  avatarFrame: text('avatar_frame').notNull().default('circle'),
  avatarMime: text('avatar_mime'),
  avatarByteSize: integer('avatar_byte_size'),
  avatarDataBase64: text('avatar_data_base64'),
  updatedAt: text('updated_at').notNull(),
});

export const agentEmotePool = pgTable('agent_emote_pool', {
  id: text('id').primaryKey(),
  emotion: text('emotion').notNull(),
  label: text('label').notNull(),
  mimeType: text('mime_type').notNull(),
  byteSize: integer('byte_size').notNull(),
  dataBase64: text('data_base64').notNull(),
  source: text('source').notNull(),
  createdAt: text('created_at').notNull(),
});
