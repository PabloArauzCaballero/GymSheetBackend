import { BadRequestException } from '@nestjs/common';
import { UserRole } from '../../common/enums/domain.enums';
import { ProgramsLifecycleService } from './programs-lifecycle.service';

const actor = { id: 'u1', role: UserRole.CLIENT, tenantId: 't1' };

function build(program: Record<string, unknown>) {
  const view = { id: 'p1' };
  const query = { owned: jest.fn().mockResolvedValue(program), viewById: jest.fn().mockResolvedValue(view) };
  const programs = { closeProgram: jest.fn(), listLifts: jest.fn().mockResolvedValue([]) };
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
    expect(programs.closeProgram).toHaveBeenCalledWith(expect.anything(), 'FINISHED', 'REPEATED', expect.anything());
    expect(out.siguiente).toEqual({ id: 'p2' });
  });

  it('elegir otra rutina desde un programa ya terminado solo registra la decisión', async () => {
    const { service, programs, activation } = build({ id: 'p1', status: 'FINISHED', closeReason: 'COMPLETED' });
    const out = await service.close(actor, 'p1', { action: 'CHOOSE_OTHER' });
    expect(out.siguiente).toBeNull();
    // Solo cambia el motivo para que «¿Qué sigue?» deje de ofrecerse.
    expect(programs.closeProgram).toHaveBeenCalledWith(expect.anything(), 'FINISHED', 'REPLACED', expect.anything());
    expect(activation.activateStrength).not.toHaveBeenCalled();
  });

  it('elegir otra con el programa activo ya vencido no deja el programa esperando decisión', async () => {
    const { service, programs } = build({ id: 'p1', status: 'ACTIVE', plannedEndDate: '2026-12-01' });
    await service.close(actor, 'p1', { action: 'CHOOSE_OTHER' });
    expect(programs.closeProgram).toHaveBeenCalledWith(expect.anything(), 'FINISHED', 'REPLACED', expect.anything());
  });

  it('un programa ya repetido o detenido sigue rechazando el cierre', async () => {
    for (const closeReason of ['REPEATED', 'USER_STOPPED']) {
      const { service } = build({ id: 'p1', status: closeReason === 'REPEATED' ? 'FINISHED' : 'STOPPED', closeReason });
      await expect(service.close(actor, 'p1', { action: 'REPEAT' })).rejects.toBeInstanceOf(BadRequestException);
    }
  });
});
