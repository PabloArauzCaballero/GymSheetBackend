import { isRecoveryDate, ProgramWeekCloseService, weekClosedMessage } from './program-week-close.service';
import { ProgramWeekModel, TrainingProgramModel } from './program.models';

/** Los avisos de cierre nombran el escalón y el escudo, y nunca culpan (P4). */
describe('aviso de cierre de semana', () => {
  it('una semana cumplida dice el escalón por su nombre', () => {
    expect(weekClosedMessage({ weekNumber: 3, fulfilled: true, multiplier: 1.6, shieldUsed: false, shieldEarned: false })).toEqual({
      subject: 'Semana cumplida',
      body: 'Semana 3 cumplida · x1,6 «En llamas»',
    });
  });

  it('avisa cuando se gana el escudo', () => {
    const message = weekClosedMessage({ weekNumber: 4, fulfilled: true, multiplier: 1.8, shieldUsed: false, shieldEarned: true });
    expect(message.subject).toBe('Semana cumplida · ganaste un escudo');
    expect(message.body).toContain('x1,8 «Imparable»');
  });

  it('cuenta que el escudo cubrió la semana y que el multiplicador se conserva', () => {
    const message = weekClosedMessage({ weekNumber: 5, fulfilled: false, multiplier: 1.8, shieldUsed: true, shieldEarned: false });
    expect(message.subject).toBe('Tu escudo te cubrió');
    expect(message.body).toContain('mantiene el x1,8 «Imparable»');
  });

  it('sin escudo dice dónde queda el multiplicador y que los puntos no se pierden', () => {
    const message = weekClosedMessage({ weekNumber: 6, fulfilled: false, multiplier: 1.4, shieldUsed: false, shieldEarned: false });
    expect(message.body).toBe('Semana 6 sin completar: el multiplicador queda en x1,4 «Encendido». Tus puntos no se pierden.');
  });
});

/** Recuperación silenciosa: lo atrasado se cierra sin avisos ni bonos. */
describe('semanas de recuperación', () => {
  it('una semana que terminó hace más de N días es de recuperación', () => {
    expect(isRecoveryDate('2026-12-06', '2026-12-30', 14)).toBe(true);
  });

  it('la semana recién vencida se cierra con normalidad', () => {
    expect(isRecoveryDate('2026-12-27', '2026-12-30', 14)).toBe(false);
  });

  it('el límite exacto todavía no es recuperación', () => {
    expect(isRecoveryDate('2026-12-16', '2026-12-30', 14)).toBe(false);
    expect(isRecoveryDate('2026-12-15', '2026-12-30', 14)).toBe(true);
  });

  it('con 0 días la recuperación queda desactivada', () => {
    expect(isRecoveryDate('2025-01-01', '2026-12-30', 0)).toBe(false);
  });
});

/**
 * El camino silencioso es lo central de la recuperación: sin libro de puntos, sin aviso,
 * sin escudo ni cambio de multiplicador, y una semana floja no cuenta (null).
 */
describe('cierre silencioso de semanas atrasadas', () => {
  const TODAY = '2026-12-30';

  function build(options: { week?: Record<string, unknown>; program?: Record<string, unknown>; programRow?: Record<string, unknown>; weeksLeft?: Record<string, unknown>[] } = {}) {
    const week = { weekNumber: 1, weekStart: '2026-11-02', fulfilled: null, closedAt: null, sessionsPlan: 3, sessionsDone: 3, isDeload: false, update: jest.fn(), ...options.week };
    const program = { id: 'p1', userId: 'u1', lane: 'STRENGTH', mode: 'STRENGTH_GOALS', multiplier: '1.40', shields: 1, update: jest.fn(), ...options.program };
    const transaction = { LOCK: { UPDATE: 'UPDATE' } };
    jest.spyOn(TrainingProgramModel, 'findByPk').mockResolvedValue(program as never);
    jest.spyOn(ProgramWeekModel, 'findOne').mockResolvedValue(week as never);
    const programs = {
      findById: jest.fn().mockResolvedValue({ id: 'p1', userId: 'u1', status: 'ACTIVE', mode: 'STRENGTH_GOALS', multiplier: '1.40', plannedEndDate: '2026-11-29', assignmentId: null, ...options.programRow }),
      listWeeks: jest.fn().mockResolvedValue(options.weeksLeft ?? [{ closedAt: new Date(), fulfilled: true }, { closedAt: new Date(), fulfilled: true }, { closedAt: new Date(), fulfilled: true }, { closedAt: new Date(), fulfilled: true }]),
      closeProgram: jest.fn(),
      listOpenWeeksEndingBefore: jest.fn().mockResolvedValue([{ weekNumber: 1 }]),
    };
    const ledger = { append: jest.fn() };
    const routines = { setAssignmentStatus: jest.fn() };
    const notifier = { notify: jest.fn().mockResolvedValue(true) };
    const events = { emit: jest.fn() };
    const dates = { today: () => TODAY };
    const sequelize = {
      transaction: jest.fn(async (fn: (t: unknown) => unknown) => fn(transaction)),
      // weekStats: 3 sesiones válidas; workRatio: todo trabajado.
      query: jest.fn(async (sql: string) => (sql.includes('GROUP BY s.id') ? [{ sets: 4, kg: '800' }, { sets: 4, kg: '800' }, { sets: 4, kg: '800' }] : [{ total: 2, worked: 2 }])),
    };
    const service = new ProgramWeekCloseService(
      programs as never, ledger as never, routines as never, notifier as never, dates as never, events as never, sequelize as never, {} as never,
    );
    return { service, week, program, programs, ledger, notifier, events };
  }

  afterEach(() => jest.restoreAllMocks());

  it('una semana floja vencida hace meses queda en null, sin libro, aviso ni escudo', async () => {
    const { service, week, program, ledger, notifier, events } = build({ week: { sessionsDone: 0 } });
    jest.spyOn(service as never, 'workRatio' as never).mockResolvedValue(0 as never);
    jest.spyOn(service as never, 'weekStats' as never).mockResolvedValue({ sessions: 0, basePoints: 0 } as never);
    const [result] = await service.closeProgram('p1', TODAY);
    expect(result).toMatchObject({ fulfilled: null, bonus: 0, silent: true, shieldUsed: false });
    expect(week.update).toHaveBeenCalledWith(expect.objectContaining({ fulfilled: null, shieldUsed: false, closedAt: expect.any(Date) }), expect.anything());
    expect(program.update).not.toHaveBeenCalled();
    expect(ledger.append).not.toHaveBeenCalled();
    expect(notifier.notify).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'PROGRAM_WEEK_CLOSED' }));
    expect(events.emit).not.toHaveBeenCalled();
  });

  it('una semana cumplida atrasada se registra como cumplida, pero sin bono ni aviso', async () => {
    const { service, week, ledger, notifier } = build();
    jest.spyOn(service as never, 'workRatio' as never).mockResolvedValue(1 as never);
    jest.spyOn(service as never, 'weekStats' as never).mockResolvedValue({ sessions: 3, basePoints: 900 } as never);
    const [result] = await service.closeProgram('p1', TODAY);
    expect(result).toMatchObject({ fulfilled: true, bonus: 0, silent: true });
    expect(week.update).toHaveBeenCalledWith(expect.objectContaining({ fulfilled: true, multiplier: '1.40' }), expect.anything());
    expect(ledger.append).not.toHaveBeenCalled();
    expect(notifier.notify).not.toHaveBeenCalled();
  });

  it('con la recuperación apagada (0 días) ninguna fecha cuenta como atrasada', () => {
    expect(isRecoveryDate('2026-11-08', TODAY, 0)).toBe(false);
  });

  it('un programa atrasado termina en FINISHED/COMPLETED sin +500 ni aviso', async () => {
    const { service, programs, ledger, notifier } = build({ programRow: { mode: 'STRENGTH_GOALS' } });
    jest.spyOn(service as never, 'workRatio' as never).mockResolvedValue(1 as never);
    jest.spyOn(service as never, 'weekStats' as never).mockResolvedValue({ sessions: 3, basePoints: 900 } as never);
    await service.closeProgram('p1', TODAY);
    expect(programs.closeProgram).toHaveBeenCalledWith(expect.anything(), 'FINISHED', 'COMPLETED', expect.anything());
    expect(ledger.append).not.toHaveBeenCalled();
    expect(notifier.notify).not.toHaveBeenCalled();
  });

  it('un programa que acaba de vencer sí avisa que terminó y paga el bono si fue cumplido', async () => {
    const { service, programs, ledger, notifier } = build({ programRow: { plannedEndDate: '2026-12-27' } });
    jest.spyOn(service as never, 'workRatio' as never).mockResolvedValue(1 as never);
    jest.spyOn(service as never, 'weekStats' as never).mockResolvedValue({ sessions: 3, basePoints: 900 } as never);
    // Solo se prueba el cierre del programa: sin semanas abiertas.
    programs.listOpenWeeksEndingBefore.mockResolvedValue([]);
    await service.closeProgram('p1', TODAY);
    expect(ledger.append).toHaveBeenCalledWith(expect.objectContaining({ reason: 'PROGRAMA_COMPLETADO' }), expect.anything());
    expect(notifier.notify).toHaveBeenCalledWith(expect.objectContaining({ type: 'PROGRAM_FINISHED' }));
  });
});
