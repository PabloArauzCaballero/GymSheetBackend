import { ProgramsRepository } from './programs.repository';

const NOW = new Date('2026-12-30T12:00:00Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);

function repo(latest: unknown) {
  const programs = { findOne: jest.fn().mockResolvedValue(latest) };
  return new ProgramsRepository(programs as never, {} as never, {} as never);
}

describe('ProgramsRepository.findAwaitingDecision', () => {
  it('devuelve el programa que terminó solo hace poco', async () => {
    const program = { status: 'FINISHED', closeReason: 'COMPLETED', closedAt: daysAgo(3) };
    await expect(repo(program).findAwaitingDecision('u1', NOW)).resolves.toBe(program);
  });

  it('no lo devuelve si el usuario ya decidió, lo detuvo o pasó el plazo', async () => {
    for (const program of [
      { status: 'FINISHED', closeReason: 'REPEATED', closedAt: daysAgo(1) },
      { status: 'FINISHED', closeReason: 'REPLACED', closedAt: daysAgo(1) },
      { status: 'STOPPED', closeReason: 'USER_STOPPED', closedAt: daysAgo(1) },
      { status: 'ACTIVE', closeReason: null, closedAt: null },
      { status: 'FINISHED', closeReason: 'COMPLETED', closedAt: daysAgo(31) },
    ]) {
      await expect(repo(program).findAwaitingDecision('u1', NOW)).resolves.toBeNull();
    }
    await expect(repo(null).findAwaitingDecision('u1', NOW)).resolves.toBeNull();
  });
});
