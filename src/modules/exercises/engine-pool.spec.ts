import { createHash } from "node:crypto";
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { enginePoolEtag, matchesIfNoneMatch, poolFileSchema } from './engine-pool';

const root = resolve(__dirname, '../../database/seeders/boot');
const pool = poolFileSchema.parse(JSON.parse(readFileSync(resolve(root, 'engine-pool.json'), 'utf8')));

describe('engine pool curado', () => {
  it('es válido y tiene el tamaño inicial esperado (~150)', () => {
    expect(pool.exercises.length).toBeGreaterThanOrEqual(150);
  });

  it('no repite claves ni nombres', () => {
    expect(new Set(pool.exercises.map((e) => e.id)).size).toBe(pool.exercises.length);
    expect(new Set(pool.exercises.map((e) => e.name)).size).toBe(pool.exercises.length);
  });

  it('cada nombre existe en el snapshot del catálogo (evita derivas silenciosas)', () => {
    const snapshot = JSON.parse(
      gunzipSync(readFileSync(resolve(root, 'exercises.snapshot.json.gz'))).toString('utf8'),
    ) as { exercises: Array<{ nombre: string }> };
    const names = new Set(snapshot.exercises.map((e) => e.nombre));
    expect(pool.exercises.filter((e) => !names.has(e.name)).map((e) => e.name)).toEqual([]);
  });

  it('cubre todos los músculos principales y los patrones básicos', () => {
    const muscles = new Set(pool.exercises.map((e) => e.primary));
    for (const m of ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'core'])
      expect(muscles.has(m as never)).toBe(true);
    const patterns = new Set(pool.exercises.map((e) => e.pattern));
    for (const p of ['squat', 'hinge', 'horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull'])
      expect(patterns.has(p as never)).toBe(true);
  });
});

describe('ETag del pool', () => {
  it('es estable para el mismo contenido y cambia con él', () => {
    const a = enginePoolEtag({ version: '1', exercises: [] });
    expect(enginePoolEtag({ version: '1', exercises: [] })).toBe(a);
    expect(enginePoolEtag({ version: '2', exercises: [] })).not.toBe(a);
  });

  it('reconoce If-None-Match (lista, débil y comodín)', () => {
    const tag = enginePoolEtag({ x: 1 });
    expect(matchesIfNoneMatch(tag, tag)).toBe(true);
    expect(matchesIfNoneMatch(`"otro", ${tag}`, tag)).toBe(true);
    expect(matchesIfNoneMatch(`W/${tag}`, tag)).toBe(true);
    expect(matchesIfNoneMatch('*', tag)).toBe(true);
    expect(matchesIfNoneMatch('"otro"', tag)).toBe(false);
    expect(matchesIfNoneMatch(undefined, tag)).toBe(false);
  });
});

describe("paridad del pool con el motor del frontend", () => {
  it("el pool sembrado es byte a byte (sin CR) el del paquete routine-engine", () => {
    // Si cambias el pool aqui, cambia el mismo archivo y esta constante en
    // GymSheetFrontend/packages/routine-engine (pool-parity.test.ts).
    const raw = readFileSync(join(__dirname, "../../database/seeders/boot/engine-pool.json"), "utf8").replace(/\r/g, "");
    expect(createHash("sha256").update(raw).digest("hex")).toBe(
      "9a3acab8f649fa3029f458b1dda8cbe5d218ad2d80b2c1d7c24a751530cb4818",
    );
  });
});
