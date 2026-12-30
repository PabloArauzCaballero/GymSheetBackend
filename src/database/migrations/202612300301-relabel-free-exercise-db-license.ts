import { DatabaseMigration } from "./migration.types";
import { executeSqlStatements } from "./sql-migration.helpers";

const OLD_LICENSE = "Unlicense (public domain)";
const NEW_LICENSE = "Sin verificar (free-exercise-db)";
const IS_FREE_EXERCISE_DB = `metadata->>'source' = 'yuhonas/free-exercise-db'`;

/**
 * Frente F4 (E03). Las láminas de `yuhonas/free-exercise-db` se cargaron como
 * «Unlicense (public domain)», pero el README de esa fuente pide no asumir
 * dominio público (issue #13). Solo datos, aditiva: la fila no se borra ni se
 * oculta, se re-etiqueta y queda marcada `metadata.licenseVerified = false`
 * para reemplazarla por láminas con licencia comprobada.
 *
 * Idempotente: solo toca filas aún con la licencia antigua. Reversible: la baja
 * restaura el texto anterior en las filas que esta migración marcó.
 */
const upStatements = [
  `UPDATE training.exercise_media
      SET license = '${NEW_LICENSE}',
          metadata = metadata || '{"licenseVerified": false}'::jsonb
    WHERE ${IS_FREE_EXERCISE_DB}
      AND license = '${OLD_LICENSE}'`,
] as const;

const downStatements = [
  `UPDATE training.exercise_media
      SET license = '${OLD_LICENSE}',
          metadata = metadata - 'licenseVerified'
    WHERE ${IS_FREE_EXERCISE_DB}
      AND license = '${NEW_LICENSE}'
      AND metadata->>'licenseVerified' = 'false'`,
] as const;

export const relabelFreeExerciseDbLicenseMigration: DatabaseMigration = {
  id: "202612300301-relabel-free-exercise-db-license",
  description:
    "Re-labels the free-exercise-db stills from 'Unlicense (public domain)' to 'Sin verificar (free-exercise-db)' with metadata.licenseVerified=false (data only, reversible).",
  up: (queryInterface, transaction) => executeSqlStatements(queryInterface, transaction, upStatements),
  down: (queryInterface, transaction) => executeSqlStatements(queryInterface, transaction, downStatements),
};
