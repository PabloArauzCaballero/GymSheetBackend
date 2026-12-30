import { routineNotHiddenByViewerSql } from './routine-discovery';

describe('routineNotHiddenByViewerSql', () => {
  const sql = routineNotHiddenByViewerSql('r');

  it('hides routines the viewer reported, in any report status', () => {
    expect(sql).toMatch(/NOT EXISTS \(\s*SELECT 1 FROM moderation\.reports rep/);
    expect(sql).toContain("rep.reporter_user_id = :viewerId AND rep.target_kind = 'ROUTINE' AND rep.target_id = r.id");
    expect(sql).not.toMatch(/rep\.status/);
  });

  it('hides authors in a block relation with the viewer, in both directions', () => {
    expect(sql).toContain('blk.blocker_id = :viewerId AND blk.blocked_id = r.created_by_user_id');
    expect(sql).toContain('blk.blocker_id = r.created_by_user_id AND blk.blocked_id = :viewerId');
  });

  it('uses the given alias and only the :viewerId bound parameter', () => {
    expect(routineNotHiddenByViewerSql('"RoutineModel"')).toContain('"RoutineModel".id');
    expect([...new Set(sql.match(/:\w+/g))]).toEqual([':viewerId']);
  });
});
