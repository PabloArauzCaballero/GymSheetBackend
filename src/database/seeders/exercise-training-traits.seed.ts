import { Logger } from "@nestjs/common";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { QueryTypes, Transaction } from "sequelize";
import { Sequelize } from "sequelize-typescript";
import { poolFileSchema } from "../../modules/exercises/engine-pool";

const logger = new Logger("ExerciseTrainingTraitsSeeder");

export const ENGINE_POOL_PATH = "src/database/seeders/boot/engine-pool.json";

/**
 * Ruta del pool presente en disco. En la imagen de producción solo existe
 * `dist/` (nest-cli copia el JSON como asset junto al seeder compilado), así
 * que se busca primero junto al módulo y luego en la ruta del repositorio.
 */
export function resolveEnginePoolFile(
  exists: (path: string) => boolean = existsSync,
  candidates: string[] = [join(__dirname, "boot", "engine-pool.json"), resolve(ENGINE_POOL_PATH)],
): string | null {
  return candidates.find((c) => exists(c)) ?? null;
}

/** Por debajo de esta cobertura Repi arma rutinas pobres: se avisa a nivel error. */
export const MIN_TRAITS_COVERAGE = 0.9;

export function traitsCoverage(result: Pick<TraitsSeedResult, "total" | "matched">): number {
  return result.total === 0 ? 0 : result.matched / result.total;
}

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
  path?: string,
): Promise<TraitsSeedResult> {
  const file = path ? (existsSync(resolve(path)) ? resolve(path) : null) : resolveEnginePoolFile();
  if (!file) {
    // Sin pool no se inventa nada ni se rompe el arranque del API.
    logger.warn({ event: "exercise_traits.pool_missing", expected: ENGINE_POOL_PATH });
    return { total: 0, matched: 0, unmatched: [] };
  }
  const pool = poolFileSchema.parse(JSON.parse(readFileSync(file, "utf8")));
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
  const result = { total: pool.exercises.length, matched, unmatched };
  if (traitsCoverage(result) < MIN_TRAITS_COVERAGE) {
    logger.error({
      event: "exercise_traits.low_coverage",
      matched,
      total: result.total,
      hint: "Importa el catalogo y ejecuta `yarn db:traits:relink` para enlazar los rasgos.",
    });
  }
  return result;
}
