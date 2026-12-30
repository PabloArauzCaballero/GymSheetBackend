import { Op } from 'sequelize';
import { RoutineStatus, RoutineVisibility, TrainingGoal } from '../../common/enums/domain.enums';
import { env } from '../../config/env';
import { routineWhereForScope } from './training.repository';

/** Legacy page-based `GET /routines` (installed apps): what each scope may list. */
const withoutViewerFilter = (where: unknown): unknown => {
  const { [Op.and]: _hidden, ...rest } = where as Record<symbol, unknown>;
  return rest;
};

describe('routineWhereForScope', () => {
  const original = env.CATALOG_HIDDEN_NAME_PREFIX;
  afterEach(() => {
    env.CATALOG_HIDDEN_NAME_PREFIX = original;
  });

  it('mine lists only the caller’s active routines, optionally by goal', () => {
    expect(routineWhereForScope('mine', 'u1')).toEqual({ createdByUserId: 'u1', status: RoutineStatus.ACTIVE });
    expect(routineWhereForScope('mine', 'u1', TrainingGoal.STRENGTH)).toEqual({
      createdByUserId: 'u1', status: RoutineStatus.ACTIVE, goal: TrainingGoal.STRENGTH,
    });
  });

  it('public/templates list published, visible, active routines (officials included, as Explorar expected)', () => {
    env.CATALOG_HIDDEN_NAME_PREFIX = undefined;
    const expected = {
      visibility: { [Op.in]: [RoutineVisibility.PUBLIC, RoutineVisibility.TEMPLATE] },
      status: RoutineStatus.ACTIVE,
      moderationState: 'VISIBLE',
    };
    const { [Op.and]: hidden, ...rest } = routineWhereForScope('public', 'u1') as Record<symbol, unknown>;
    expect(rest).toEqual(expected);
    expect(hidden).toHaveLength(1);
    expect(withoutViewerFilter(routineWhereForScope('templates', 'u1'))).toEqual(expected);
    expect(withoutViewerFilter(routineWhereForScope('public', 'u1', TrainingGoal.STRENGTH))).toEqual({ ...expected, goal: TrainingGoal.STRENGTH });
  });

  it('hides automated-test routines by CATALOG_HIDDEN_NAME_PREFIX, escaping LIKE wildcards', () => {
    env.CATALOG_HIDDEN_NAME_PREFIX = 'smoke_%';
    expect(routineWhereForScope('public', 'u1')).toMatchObject({ name: { [Op.notLike]: 'smoke\\_\\%%' } });
    expect(routineWhereForScope('templates', 'u1')).toMatchObject({ name: { [Op.notLike]: 'smoke\\_\\%%' } });
    expect(routineWhereForScope('mine', 'u1')).not.toHaveProperty('name');
  });
});

describe('routineWhereForScope: reported and blocked routines', () => {
  const literalSql = (where: unknown): string => {
    const clauses = (where as Record<symbol, Array<{ val: string }>>)[Op.and];
    return clauses.map((clause) => clause.val).join(' ');
  };

  it.each(['public', 'templates'] as const)('%s excludes what the viewer reported and blocked authors', (scope) => {
    const sql = literalSql(routineWhereForScope(scope, 'u1'));
    expect(sql).toContain('moderation.reports');
    expect(sql).toContain('social.user_blocks');
    expect(sql).toContain('"RoutineModel".id');
  });

  it('mine does not filter: they are the caller\'s own routines', () => {
    expect((routineWhereForScope('mine', 'u1') as Record<symbol, unknown>)[Op.and]).toBeUndefined();
  });
});
