import { DatabaseMigration } from "./migration.types";
import { executeSqlStatements } from "./sql-migration.helpers";

/**
 * Frente F3: rasgos de entrenamiento por ejercicio (patrón de movimiento,
 * mecánica, dificultad, estrés articular, unilateralidad). Tabla nueva y
 * aditiva; el catálogo `public.ejercicios` no cambia. Las filas las siembra
 * `seedExerciseTrainingTraits` desde `data/engine-pool/engine-pool.json`.
 */
const upStatements = [
  `CREATE TABLE IF NOT EXISTS training.exercise_training_traits (
     ejercicio_id uuid PRIMARY KEY REFERENCES public.ejercicios(id) ON DELETE CASCADE,
     pool_key varchar(120) NOT NULL UNIQUE,
     movement_pattern varchar(32) NOT NULL,
     mechanics varchar(12) NOT NULL CHECK (mechanics IN ('compound', 'isolation')),
     primary_muscle varchar(24) NOT NULL,
     secondary_muscles jsonb NOT NULL DEFAULT '[]'::jsonb,
     equipment_tags jsonb NOT NULL DEFAULT '[]'::jsonb,
     difficulty smallint NOT NULL CHECK (difficulty BETWEEN 1 AND 3),
     joint_stress jsonb NOT NULL DEFAULT '{}'::jsonb,
     unilateral boolean NOT NULL DEFAULT false,
     tier smallint NOT NULL DEFAULT 2 CHECK (tier BETWEEN 1 AND 3),
     name_es varchar(160),
     pool_version varchar(32) NOT NULL,
     created_at timestamptz NOT NULL DEFAULT now(),
     updated_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS exercise_training_traits_pattern_idx ON training.exercise_training_traits (movement_pattern)`,
];

const downStatements = [`DROP TABLE IF EXISTS training.exercise_training_traits`];

export const exerciseTrainingTraitsMigration: DatabaseMigration = {
  id: "202612300202-exercise-training-traits",
  description: "Creates training.exercise_training_traits for the Repi routine engine.",
  up: (queryInterface, transaction) =>
    executeSqlStatements(queryInterface, transaction, upStatements),
  down: (queryInterface, transaction) =>
    executeSqlStatements(queryInterface, transaction, downStatements),
};
