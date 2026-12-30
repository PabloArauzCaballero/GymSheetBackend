import { DatabaseMigration } from "./migration.types";
import { executeSqlStatements } from "./sql-migration.helpers";

/** Optional storage key of the thumbnail generated at upload (NULL = not generated yet, lazily backfilled). */
const upStatements = [
  `ALTER TABLE profile.stories ADD COLUMN IF NOT EXISTS thumbnail_key text NULL`,
] as const;

const downStatements = [
  `ALTER TABLE profile.stories DROP COLUMN IF EXISTS thumbnail_key`,
] as const;

export const storyThumbnailKeyMigration: DatabaseMigration = {
  id: "202612300501-story-thumbnail-key",
  description: "Optional storage key of the thumbnail generated at upload (NULL = not generated yet, lazily backfilled).",
  up: (queryInterface, transaction) => executeSqlStatements(queryInterface, transaction, upStatements),
  down: (queryInterface, transaction) => executeSqlStatements(queryInterface, transaction, downStatements),
};
