import { DatabaseMigration } from "./migration.types";
import { executeSqlStatements } from "./sql-migration.helpers";

/**
 * Frente F5: vídeos tutoriales de YouTube incrustados, con crédito al canal.
 *
 * Solo aditiva: una tabla nueva y nada tocado en `training.exercise_media`
 * (cuyos `provider`/`status` son enums cerrados que las apps instaladas ya
 * parsean). Un vídeo de YouTube no se descarga ni se copia: se guarda el id,
 * el crédito (canal) y el estado de revisión. No se guardan suscriptores.
 *
 * Nada se muestra hasta que alguien con permiso de catálogo lo aprueba:
 * `PROPOSED` -> `APPROVED` | `REJECTED`; el job de verificación mueve a
 * `BROKEN` lo que YouTube ya no sirve. `channel_id` y `made_for_kids` son
 * opcionales porque oEmbed no los devuelve.
 */
const upStatements = [
  `CREATE SCHEMA IF NOT EXISTS training`,
  `CREATE TABLE IF NOT EXISTS training.exercise_video_refs (
     id uuid PRIMARY KEY,
     ejercicio_id uuid NOT NULL REFERENCES public.ejercicios(id) ON DELETE CASCADE,
     video_id varchar(11) NOT NULL,
     title varchar(300),
     channel_id varchar(40),
     channel_name varchar(160) NOT NULL,
     channel_url varchar(300) NOT NULL,
     language varchar(2) NOT NULL,
     start_seconds integer,
     end_seconds integer,
     priority integer NOT NULL DEFAULT 100,
     status varchar(16) NOT NULL DEFAULT 'PROPOSED',
     proposed_by uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
     approved_by uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
     approved_at timestamptz,
     rejected_reason varchar(300),
     verified_at timestamptz,
     made_for_kids boolean,
     created_at timestamptz NOT NULL DEFAULT now(),
     updated_at timestamptz NOT NULL DEFAULT now(),
     CONSTRAINT exercise_video_refs_video_id_chk CHECK (video_id ~ '^[A-Za-z0-9_-]{11}$'),
     CONSTRAINT exercise_video_refs_language_chk CHECK (language IN ('es', 'en')),
     CONSTRAINT exercise_video_refs_status_chk CHECK (status IN ('PROPOSED', 'APPROVED', 'REJECTED', 'BROKEN')),
     CONSTRAINT exercise_video_refs_range_chk CHECK (
       (start_seconds IS NULL OR start_seconds >= 0)
       AND (end_seconds IS NULL OR end_seconds > COALESCE(start_seconds, 0))
     ),
     CONSTRAINT exercise_video_refs_unique_video UNIQUE (ejercicio_id, video_id)
   )`,
  `CREATE INDEX IF NOT EXISTS exercise_video_refs_exercise_idx
     ON training.exercise_video_refs (ejercicio_id, status, priority)`,
  `CREATE INDEX IF NOT EXISTS exercise_video_refs_queue_idx
     ON training.exercise_video_refs (status, created_at, id)`,
];

export const exerciseVideoRefsMigration: DatabaseMigration = {
  id: "202612300401-exercise-video-refs",
  description: "Creates training.exercise_video_refs for credited YouTube tutorials (F5).",
  async up(queryInterface, transaction) {
    await executeSqlStatements(queryInterface, transaction, upStatements);
  },
  async down(queryInterface, transaction) {
    await executeSqlStatements(queryInterface, transaction, [
      `DROP TABLE IF EXISTS training.exercise_video_refs`,
    ]);
  },
};
