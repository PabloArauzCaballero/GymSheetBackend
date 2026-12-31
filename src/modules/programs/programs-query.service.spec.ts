import { ProgramsQueryService } from './programs-query.service';

function build(active: unknown, pending: unknown) {
  const programs = {
    findActive: jest.fn(async (_u: string, lane: string) => (lane === 'STRENGTH' ? active : null)),
    findAwaitingDecision: jest.fn().mockResolvedValue(pending),
  };
  const service = new ProgramsQueryService(programs as never, {} as never, {} as never);
  jest.spyOn(service, 'view').mockImplementation(async (p) => ({ id: (p as { id: string }).id }) as never);
  return { service, programs };
}

describe('ProgramsQueryService.getActive', () => {
  it('fuerza solo trae programas activos: el pendiente va en un campo aparte', async () => {
    const { service } = build(null, { id: 'old' });
    const out = await service.getActive('u1');
    expect(out.fuerza).toBeNull();
    expect(out.pendienteDecision).toEqual({ id: 'old' });
  });

  it('con un programa activo no se ofrece el pendiente', async () => {
    const { service, programs } = build({ id: 'now' }, { id: 'old' });
    const out = await service.getActive('u1');
    expect(out.fuerza).toEqual({ id: 'now' });
    expect(out.pendienteDecision).toBeNull();
    expect(programs.findAwaitingDecision).not.toHaveBeenCalled();
  });
});
