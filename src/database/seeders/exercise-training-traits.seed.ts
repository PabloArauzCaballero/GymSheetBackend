import { Logger } from "@nestjs/common";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { QueryTypes, Transaction } from "sequelize";
import { Sequelize } from "sequelize-typescript";
import { poolFileSchema } from "../../modules/exercises/engine-pool";

const logger = new Logger("ExerciseTrainingTraitsSeeder");

export const ENGINE_POOL_PATH = "src/database/seeders/boot/engine-pool.json";

export type TraitsSeedResult = { total: number; matched: number; unmatched: string[] };

/**
 * Siembra los rasgos de entrenamiento curados (F3) enlazándolos con el
 * catálogo por NOMBRE canónico (`ejercicios.nombre`, ejercicio global activo).
 * Idempotente: re-ejecutar actualiza los rasgos de las filas ya enlazadas. Un
 * nombre que no existe en el catálogo se informa y se omite: no rompe el
 * arranque (el catálogo puede ser parcial en un entorno de pruebas).
 */
export async function seedExerciseTrainingTraits(
  sequelize: Sequelize,
  transaction: Transaction,
  path: string = ENGINE_POOL_PATH,
): Promise<TraitsSeedResult> {
  const pool = poolFileSchema.parse(JSON.parse(readFileSync(resolve(path), "utf8")));
  const unmatched: string[] = [];
  let matched = 0;
  for (const item of pool.exercises) {
    const rows = await sequelize.query<{ id: string }>(
      `SELECT id FROM public.ejercicios
       WHERE nombre = :name AND created_by_usuario_id IS NULL
       ORDER BY created_at ASC, id ASC LIMIT 1`,
      { type: QueryTypes.SELECT, replacements: { name: item.name }, transaction },
    );
    if (rows.length === 0) {
      unmatched.push(item.name);
      continue;
    }
    await sequelize.query(
      `INSERT INTO training.exercise_training_traits
         (ejercicio_id, pool_key, movement_pattern, mechanics, primary_muscle, secondary_muscles,
          equipment_tags, difficulty, joint_stress, unilateral, tier, name_es, pool_version)
       VALUES (:exerciseId, :key, :pattern, :mechanics, :primary, CAST(:secondary AS jsonb),
          CAST(:equipment AS jsonb), :difficulty, CAST(:stress AS jsonb), :unilateral, :tier, :nameEs, :version)
       ON CONFLICT (ejercicio_id) DO UPDATE SET
         pool_key = EXCLUDED.pool_key, movement_pattern = EXCLUDED.movement_pattern,
         mechanics = EXCLUDED.mechanics, primary_muscle = EXCLUDED.primary_muscle,
         secondary_muscles = EXCLUDED.secondary_muscles, equipment_tags = EXCLUDED.equipment_tags,
         difficulty = EXCLUDED.difficulty, joint_stress = EXCLUDED.joint_stress,
         unilateral = EXCLUDED.unilateral, tier = EXCLUDED.tier, name_es = EXCLUDED.name_es,
         pool_version = EXCLUDED.pool_version, updated_at = now()`,
      {
        type: QueryTypes.INSERT,
        transaction,
        replacements: {
          exerciseId: rows[0].id,
          key: item.id,
          pattern: item.pattern,
          mechanics: item.mechanics,
          primary: item.primary,
          secondary: JSON.stringify(item.secondary),
          equipment: JSON.stringify(item.equipment),
          difficulty: item.difficulty,
          stress: JSON.stringify(item.stress),
          unilateral: item.unilateral,
          tier: item.tier,
          nameEs: item.nameEs,
          version: pool.version,
        },
      },
    );
    matched += 1;
  }
  if (unmatched.length > 0) {
    logger.warn({ event: "exercise_traits.unmatched", count: unmatched.length, sample: unmatched.slice(0, 5) });
  }
  return { total: pool.exercises.length, matched, unmatched };
}
