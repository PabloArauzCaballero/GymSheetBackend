import { updateExerciseSchema } from '../../modules/exercises/exercises.schemas';
import { cardioPlanPatchSchema } from '../../modules/programs/cardio.schemas';
import { updateBadgeSchema, updateLevelSchema } from '../../modules/progression/progression.schemas';
import { businessProfilePatchSchema } from '../../modules/business-accounts/business-accounts.schemas';
import { withoutDefaults } from './without-defaults';
import { z } from 'zod';

/**
 * En zod 4 `.partial()` conserva los `.default()` internos: un PATCH de un solo
 * campo pisaria el resto. Estos tests fijan que los esquemas de edicion solo
 * devuelven lo que el cliente envio.
 */
describe('esquemas de edicion (PATCH) no heredan defaults', () => {
  it('updateExerciseSchema: {nombre} no inventa equipoIds', () => {
    const result = updateExerciseSchema.safeParse({ nombre: 'Press' });
    expect(result.success && result.data).toEqual({ name: 'Press' });
    expect(updateExerciseSchema.safeParse({}).success).toBe(false);
  });

  it('cardioPlanPatchSchema: {nombre} no anade weeklyProgressionPct', () => {
    const result = cardioPlanPatchSchema.safeParse({ nombre: 'Plan' });
    expect(result.success && result.data).toEqual({ name: 'Plan' });
    expect(cardioPlanPatchSchema.safeParse({}).success).toBe(false);
    const withPct = cardioPlanPatchSchema.safeParse({ progresionPctSemana: 3 });
    expect(withPct.success && withPct.data).toEqual({ weeklyProgressionPct: 3 });
  });

  it('updateLevelSchema: solo devuelve lo enviado y {} falla', () => {
    const result = updateLevelSchema.safeParse({ name: 'Bronce' });
    expect(result.success && result.data).toEqual({ name: 'Bronce' });
    expect(updateLevelSchema.safeParse({}).success).toBe(false);
  });

  it('updateBadgeSchema: solo devuelve lo enviado y {} falla', () => {
    const result = updateBadgeSchema.safeParse({ name: 'Racha' });
    expect(result.success && result.data).toEqual({ name: 'Racha' });
    expect(updateBadgeSchema.safeParse({}).success).toBe(false);
  });

  it('withoutDefaults desenvuelve ZodDefault y respeta el resto', () => {
    const shape = withoutDefaults({ a: z.number().default(1), b: z.string() });
    expect(z.object(shape).partial().parse({})).toEqual({});
    expect(z.object(shape).partial().parse({ b: 'x' })).toEqual({ b: 'x' });
  });
});

describe('businessProfilePatchSchema.contactInfo admite claves parciales', () => {
  it('acepta {phone} y rechaza claves desconocidas', () => {
    expect(businessProfilePatchSchema.safeParse({ contactInfo: { phone: 'x' } }).success).toBe(true);
    expect(businessProfilePatchSchema.safeParse({ contactInfo: { foo: 'x' } }).success).toBe(false);
  });
});
