import { DatabaseMigration } from "./migration.types";
import { executeSqlStatements } from "./sql-migration.helpers";

/** Adds chat.conversations.last_activity_at (listing sort key) and the paging index on messages. Additive; backfilled from existing rows. */
const upStatements = [
  `ALTER TABLE chat.conversations ADD COLUMN IF NOT EXISTS last_activity_at timestamptz NULL`,
  `UPDATE chat.conversations c
      SET last_activity_at = GREATEST(
        (SELECT max(m.created_at) FROM chat.messages m WHERE m.conversation_id = c.id),
        (SELECT max(e.created_at) FROM chat.conversation_events e WHERE e.conversation_id = c.id),
        (SELECT max(t.created_at) FROM chat.conversation_timer_events t WHERE t.conversation_id = c.id)
      )`,
  `CREATE OR REPLACE FUNCTION chat.bump_conversation_activity() RETURNS trigger AS $fn$
   BEGIN
     UPDATE chat.conversations
        SET last_activity_at = GREATEST(COALESCE(last_activity_at, NEW.created_at), NEW.created_at)
      WHERE id = NEW.conversation_id;
     RETURN NEW;
   END
   $fn$ LANGUAGE plpgsql`,
  `DROP TRIGGER IF EXISTS tr_chat_messages_activity ON chat.messages`,
  `CREATE TRIGGER tr_chat_messages_activity AFTER INSERT ON chat.messages
     FOR EACH ROW EXECUTE FUNCTION chat.bump_conversation_activity()`,
  `DROP TRIGGER IF EXISTS tr_chat_events_activity ON chat.conversation_events`,
  `CREATE TRIGGER tr_chat_events_activity AFTER INSERT ON chat.conversation_events
     FOR EACH ROW EXECUTE FUNCTION chat.bump_conversation_activity()`,
  `DROP TRIGGER IF EXISTS tr_chat_timer_events_activity ON chat.conversation_timer_events`,
  `CREATE TRIGGER tr_chat_timer_events_activity AFTER INSERT ON chat.conversation_timer_events
     FOR EACH ROW EXECUTE FUNCTION chat.bump_conversation_activity()`,
  `CREATE INDEX IF NOT EXISTS ix_chat_messages_conversation_page
     ON chat.messages (conversation_id, created_at DESC, id DESC)`,
  `CREATE INDEX IF NOT EXISTS ix_chat_participants_user_conversation
     ON chat.participants (user_id, conversation_id)`,
] as const;

const downStatements = [
  `DROP TRIGGER IF EXISTS tr_chat_timer_events_activity ON chat.conversation_timer_events`,
  `DROP TRIGGER IF EXISTS tr_chat_events_activity ON chat.conversation_events`,
  `DROP TRIGGER IF EXISTS tr_chat_messages_activity ON chat.messages`,
  `DROP FUNCTION IF EXISTS chat.bump_conversation_activity()`,
  `DROP INDEX IF EXISTS chat.ix_chat_participants_user_conversation`,
  `DROP INDEX IF EXISTS chat.ix_chat_messages_conversation_page`,
  `ALTER TABLE chat.conversations DROP COLUMN IF EXISTS last_activity_at`,
] as const;

export const chatConversationActivityMigration: DatabaseMigration = {
  id: "202612300502-chat-conversation-activity",
  description: "Adds chat.conversations.last_activity_at (listing sort key) and the paging index on messages. Additive; backfilled from existing rows.",
  up: (queryInterface, transaction) => executeSqlStatements(queryInterface, transaction, upStatements),
  down: (queryInterface, transaction) => executeSqlStatements(queryInterface, transaction, downStatements),
};
