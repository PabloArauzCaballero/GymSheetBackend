import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { E2eApp, bootE2eApp } from './support/e2e-app';

/**
 * Puerta de acceso de los vídeos de YouTube (F5) con HTTP real: la propuesta
 * exige sesión y la cola de revisión es solo de SYSTEM_ADMIN. No toca YouTube:
 * las peticiones que pasan la puerta usan ids que fallan antes de la red.
 */
describe('vídeos de ejercicios, acceso (e2e, F5)', () => {
  let e2e: E2eApp;
  let admin: { token: string; id: string };
  let member: { token: string; id: string };
  let moderator: { token: string; id: string };
  const tag = `vid${Date.now().toString(36)}`;

  beforeAll(async () => {
    e2e = await bootE2eApp();
    admin = await e2e.platformAdmin(`${tag}-admin`);
    member = await e2e.register(`${tag}-member`);
    moderator = await e2e.register(`${tag}-mod`);
    await e2e.promote(moderator.id, 'MODERATOR');
  }, 60000);

  afterAll(async () => {
    await e2e.app.close();
  });

  const exerciseId = randomUUID();

  it('POST /exercises/:id/video-proposals exige sesión', async () => {
    await request(e2e.http).post(e2e.url(`/exercises/${exerciseId}/video-proposals`)).send({ video: 'dQw4w9WgXcQ', language: 'es' }).expect(401);
  });

  it('una cuenta autenticada llega al servicio (cuerpo inválido: 400, no 401/403)', async () => {
    await e2e.as(member.token).post(`/exercises/${exerciseId}/video-proposals`).send({ video: '', language: 'xx' }).expect(400);
  });

  it.each([
    ['GET', '/admin/exercise-videos'],
    ['POST', `/admin/exercise-videos/${randomUUID()}/approve`],
    ['POST', `/admin/exercise-videos/${randomUUID()}/reject`],
  ])('%s %s: 401 sin token, 403 para un miembro y para un moderador', async (method, path) => {
    const anonymous = request(e2e.http);
    await (method === 'GET' ? anonymous.get(e2e.url(path)) : anonymous.post(e2e.url(path)).send({})).expect(401);
    for (const token of [member.token, moderator.token]) {
      const api = e2e.as(token);
      await (method === 'GET' ? api.get(path) : api.post(path).send({})).expect(403);
    }
  });

  it('GET /admin/exercise-videos responde 200 a SYSTEM_ADMIN', async () => {
    await e2e.as(admin.token).get('/admin/exercise-videos').expect(200);
  });
});
