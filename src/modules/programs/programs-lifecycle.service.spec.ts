import { BadRequestException } from '@nestjs/common';
import { UserRole } from '../../common/enums/domain.enums';
import { ProgramsLifecycleService } from './programs-lifecycle.service';

const actor = { id: 'u1', role: UserRole.CLIENT, tenantId: 't1' };

function build(program: Record<string, unknown>) {
  const view = { id: 'p1' };
  const query = { owned: jest.fn().mockResolvedValue(program), viewById: jest.fn().mockResolvedValue(view) };
  const programs = {
    closeProgram: jest.fn(),
    claimAwaitingDecision: jest.fn().mockResolvedValue(true),
    releaseAwaitingDecision: jest.fn(),
    listLifts: jest.fn().mockResolvedValue([]),
  };
  const routines = { setAssignmentStatus: jest.fn() };
  const activation = { activateStrength: jest.fn().mockResolvedValue({ id: 'p2' }) };
  const dates = { today: () => '2026-12-30', addDays: (d: string) => d };
  const sequelize = { transaction: jest.fn(async (fn: (t: unknown) => unknown) => fn({})) };
  const service = new ProgramsLifecycleService(
    programs as never,
    routines as never,
    query as never,
    activation as never,
    dates as never,
    sequelize as never,
  );
  return { service, programs, activation };
}

describe('ProgramsLifecycleService.close', () => {
  it('un programa que terminó solo sigue ofreciendo repetir', async () => {
    const { service, programs, activation } = build({
      id: 'p1', status: 'FINISHED', closeReason: 'COMPLETED', routineId: 'r1', mode: 'NONE', config: {}, plannedEndDate: '2026-12-01',
    });
    const out = await service.close(actor, 'p1', { action: 'REPEAT' });
    expect(activation.activateStrength).toHaveBeenCalled();
    expect(programs.claimAwaitingDecision).toHaveBeenCalledWith('p1', 'FINISHED', 'REPEATED');
    expect(out.siguiente).toEqual({ id: 'p2' });
    // El claim ya lo cerró como REPEATED: no se vuelve a cerrar.
    expect(programs.closeProgram).not.toHaveBeenCalled();
  });

  it('elegir otra rutina desde un programa ya terminado solo registra la decisión', async () => {
    const { service, programs, activation } = build({ id: 'p1', status: 'FINISHED', closeReason: 'COMPLETED' });
    const out = await service.close(actor, 'p1', { action: 'CHOOSE_OTHER' });
    expect(out.siguiente).toBeNull();
    // Solo cambia el motivo para que «¿Qué sigue?» deje de ofrecerse.
    expect(programs.claimAwaitingDecision).toHaveBeenCalledWith('p1', 'FINISHED', 'REPLACED');
    expect(activation.activateStrength).not.toHaveBeenCalled();
  });

  it('terminar desde un programa ya terminado lo deja STOPPED/USER_STOPPED como el flujo normal', async () => {
    const { service, programs } = build({ id: 'p1', status: 'FINISHED', closeReason: 'COMPLETED' });
    await service.close(actor, 'p1', { action: 'STOP' });
    expect(programs.claimAwaitingDecision).toHaveBeenCalledWith('p1', 'STOPPED', 'USER_STOPPED');
  });

  it('dos repeticiones simultáneas: la que pierde la decisión no crea otro programa', async () => {
    const { service, programs, activation } = build({ id: 'p1', status: 'FINISHED', closeReason: 'COMPLETED', routineId: 'r1', mode: 'NONE', config: {} });
    programs.claimAwaitingDecision.mockResolvedValue(false);
    await expect(service.close(actor, 'p1', { action: 'REPEAT' })).rejects.toBeInstanceOf(BadRequestException);
    expect(activation.activateStrength).not.toHaveBeenCalled();
  });

  it('si repetir falla se devuelve la decisión pendiente', async () => {
    const { service, programs } = build({ id: 'p1', status: 'FINISHED', closeReason: 'COMPLETED', routineId: null, config: {}, closedAt: new Date(0) });
    await expect(service.close(actor, 'p1', { action: 'REPEAT' })).rejects.toBeInstanceOf(BadRequestException);
    expect(programs.releaseAwaitingDecision).toHaveBeenCalledWith('p1', new Date(0));
  });

  it('elegir otra con el programa activo ya vencido no deja el programa esperando decisión', async () => {
    const { service, programs } = build({ id: 'p1', status: 'ACTIVE', plannedEndDate: '2026-12-01' });
    await service.close(actor, 'p1', { action: 'CHOOSE_OTHER' });
    expect(programs.closeProgram).toHaveBeenCalledWith(expect.anything(), 'FINISHED', 'REPLACED', expect.anything());
  });

  it('un programa pendiente de hace más de 30 días todavía puede decidirse a mano', async () => {
    const { service, programs } = build({ id: 'p1', status: 'FINISHED', closeReason: 'COMPLETED', closedAt: new Date('2026-01-01') });
    await service.close(actor, 'p1', { action: 'CHOOSE_OTHER' });
    expect(programs.claimAwaitingDecision).toHaveBeenCalledWith('p1', 'FINISHED', 'REPLACED');
  });

  it('un programa ya repetido o detenido sigue rechazando el cierre', async () => {
    for (const closeReason of ['REPEATED', 'USER_STOPPED']) {
      const { service } = build({ id: 'p1', status: closeReason === 'REPEATED' ? 'FINISHED' : 'STOPPED', closeReason });
      await expect(service.close(actor, 'p1', { action: 'REPEAT' })).rejects.toBeInstanceOf(BadRequestException);
    }
  });
});
