/**
 * What a viewer is never shown when browsing community routines. Both lists
 * that surface other people's routines apply it, so web and mobile agree:
 * the cursor catalog (`public`, `official`, `all` tabs) and the legacy page
 * list of mobile «Explorar rutinas» (`scope=public|templates&page`).
 *
 * - Reports: a routine the viewer reported, in any report status (open,
 *   resolved or dismissed), stays hidden from that viewer. Others still see it.
 * - Blocks: mutual; nothing by an author who blocked the viewer or whom the
 *   viewer blocked.
 *
 * Opening a routine by id is unchanged (`canViewRoutine`): a link someone was
 * given still works; this only decides what is surfaced in lists. The catalog
 * cursor is an offset, so reporting or blocking while paging can shift the
 * remaining results and skip one card; the next refresh is exact.
 *
 * `r` is the routines table alias, already quoted if needed. The only bound
 * parameter is `:viewerId` (never an interpolated value). Reports are looked up
 * by `ix_moderation_reports_reporter_target`, blocks by their primary key and
 * `ix_social_user_blocks_blocked`.
 */
export function routineNotHiddenByViewerSql(r: string): string {
  return `NOT EXISTS (
      SELECT 1 FROM moderation.reports rep
       WHERE rep.reporter_user_id = :viewerId AND rep.target_kind = 'ROUTINE' AND rep.target_id = ${r}.id)
    AND NOT EXISTS (
      SELECT 1 FROM social.user_blocks blk
       WHERE (blk.blocker_id = :viewerId AND blk.blocked_id = ${r}.created_by_user_id)
          OR (blk.blocker_id = ${r}.created_by_user_id AND blk.blocked_id = :viewerId))`;
}
