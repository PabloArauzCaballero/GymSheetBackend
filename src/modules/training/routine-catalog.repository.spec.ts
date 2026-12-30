import { QueryTypes } from 'sequelize';
import { RoutineCatalogRepository } from './routine-catalog.repository';
import { RoutineCatalogQuery } from './routine-catalog.schemas';

const viewer = { id: 'viewer-1', tenantId: 'default' };

function repositoryWith(query: jest.Mock): RoutineCatalogRepository {
  return new RoutineCatalogRepository({ sequelize: { query } } as never);
}

const queryFor = (scope: RoutineCatalogQuery['scope']): RoutineCatalogQuery =>
  ({ scope, orden: 'recientes', limit: 20 });

describe('RoutineCatalogRepository.list: reported and blocked routines', () => {
  it.each(['public', 'official', 'all'] as const)('%s hides reported routines and blocked authors', async (scope) => {
    const query = jest.fn().mockResolvedValue([]);
    await repositoryWith(query).list(queryFor(scope), viewer, 0);
    const [sql, options] = query.mock.calls[0] as [string, { type: QueryTypes; replacements: Record<string, unknown> }];
    expect(sql).toContain('FROM moderation.reports rep');
    expect(sql).toContain('FROM social.user_blocks blk');
    expect(sql).toContain('rep.target_id = r.id');
    expect(options.replacements.viewerId).toBe('viewer-1');
  });

  it.each(['mine', 'shared'] as const)('%s is not filtered: they are the viewer\'s own or explicitly shared', async (scope) => {
    const query = jest.fn().mockResolvedValue([]);
    await repositoryWith(query).list(queryFor(scope), viewer, 0);
    const [sql] = query.mock.calls[0] as [string];
    expect(sql).not.toContain('moderation.reports');
    expect(sql).not.toContain('social.user_blocks');
  });
});
