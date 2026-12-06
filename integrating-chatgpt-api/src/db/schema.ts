import { bigserial, boolean, index, jsonb, pgTable, smallint, text, timestamp } from "drizzle-orm/pg-core";
import type { Attachment, ImageInfo, Mode, Role, Source } from "@/lib/types";

export const conversations = pgTable("conversations", {
  id: text("id").primaryKey(),
  title: text("title").notNull().default("New chat"),
  model: text("model").notNull().default("luoai"),
  mode: text("mode").$type<Mode>().notNull().default("chat"),
  pinned: boolean("pinned").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const messages = pgTable(
  "messages",
  {
    id: text("id").primaryKey(),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    role: text("role").$type<Role>().notNull(),
    content: text("content").notNull().default(""),
    attachments: jsonb("attachments").$type<Attachment[]>().notNull().default([]),
    sources: jsonb("sources").$type<Source[]>().notNull().default([]),
    images: jsonb("images").$type<ImageInfo[]>().notNull().default([]),
    reasoning: text("reasoning"),
    model: text("model"),
    mode: text("mode").$type<Mode>(),
    feedback: smallint("feedback"),
    seq: bigserial("seq", { mode: "number" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("messages_conversation_seq_idx").on(t.conversationId, t.seq)]
);

export const memories = pgTable("memories", {
  id: text("id").primaryKey(),
  content: text("content").notNull(),
  source: text("source").notNull().default("auto"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
