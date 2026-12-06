import { sql } from "drizzle-orm";
import { db } from "./index";

/**
 * Idempotent schema bootstrap. `npx drizzle-kit push` is the canonical way to
 * apply the schema, but this guard keeps the app usable if it ever starts
 * against an empty database.
 */
let ready: Promise<void> | null = null;

export function ensureSchema(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS conversations (
          id text PRIMARY KEY,
          title text NOT NULL DEFAULT 'New chat',
          model text NOT NULL DEFAULT 'luoai',
          mode text NOT NULL DEFAULT 'chat',
          pinned boolean NOT NULL DEFAULT false,
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        );
      `);
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS messages (
          id text PRIMARY KEY,
          conversation_id text NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
          role text NOT NULL,
          content text NOT NULL DEFAULT '',
          attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
          sources jsonb NOT NULL DEFAULT '[]'::jsonb,
          images jsonb NOT NULL DEFAULT '[]'::jsonb,
          reasoning text,
          model text,
          mode text,
          feedback smallint,
          seq bigserial NOT NULL,
          created_at timestamptz NOT NULL DEFAULT now()
        );
      `);
      await db.execute(sql`CREATE INDEX IF NOT EXISTS messages_conversation_seq_idx ON messages (conversation_id, seq);`);
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS memories (
          id text PRIMARY KEY,
          content text NOT NULL,
          source text NOT NULL DEFAULT 'auto',
          created_at timestamptz NOT NULL DEFAULT now()
        );
      `);
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS settings (
          key text PRIMARY KEY,
          value jsonb NOT NULL,
          updated_at timestamptz NOT NULL DEFAULT now()
        );
      `);
    })().catch((err) => {
      ready = null;
      throw err;
    });
  }
  return ready;
}
