import { DatabaseMigration } from "./migration.types";
import { executeSqlStatements } from "./sql-migration.helpers";

/**
 * Frente F3 (Repi te la arma): datos opcionales de onboarding que el motor de
 * rutinas necesita para recomendar. Todas las columnas son NULL-ables y sin
 * `NOT NULL`: las apps instaladas no las envían y siguen funcionando.
 *
 * `limitations` guarda solo CÓDIGOS de una lista cerrada (rodilla, hombro...),
 * nunca texto libre; se acepta únicamente con `consent_health` (regla en el
 * servicio de onboarding).
 */
const upStatements = [
  `ALTER TABLE profile.onboarding ADD COLUMN IF NOT EXISTS session_minutes integer`,
  `ALTER TABLE profile.onboarding ADD COLUMN IF NOT EXISTS limitations jsonb`,
  `ALTER TABLE profile.onboarding ADD COLUMN IF NOT EXISTS focus_muscles jsonb`,
  `ALTER TABLE profile.onboarding ADD COLUMN IF NOT EXISTS sport varchar(60)`,
  `ALTER TABLE profile.onboarding ADD COLUMN IF NOT EXISTS days_available jsonb`,
  `ALTER TABLE profile.onboarding DROP CONSTRAINT IF EXISTS onboarding_session_minutes_check`,
  `ALTER TABLE profile.onboarding ADD CONSTRAINT onboarding_session_minutes_check CHECK (session_minutes IS NULL OR session_minutes BETWEEN 15 AND 180)`,
];

const downStatements = [
  `ALTER TABLE profile.onboarding DROP CONSTRAINT IF EXISTS onboarding_session_minutes_check`,
  `ALTER TABLE profile.onboarding DROP COLUMN IF EXISTS days_available`,
  `ALTER TABLE profile.onboarding DROP COLUMN IF EXISTS sport`,
  `ALTER TABLE profile.onboarding DROP COLUMN IF EXISTS focus_muscles`,
  `ALTER TABLE profile.onboarding DROP COLUMN IF EXISTS limitations`,
  `ALTER TABLE profile.onboarding DROP COLUMN IF EXISTS session_minutes`,
];

export const onboardingRepiInputsMigration: DatabaseMigration = {
  id: "202612300201-onboarding-repi-inputs",
  description:
    "Adds optional onboarding inputs for the Repi routine engine (session minutes, limitations, focus muscles, sport, available days).",
  up: (queryInterface, transaction) =>
    executeSqlStatements(queryInterface, transaction, upStatements),
  down: (queryInterface, transaction) =>
    executeSqlStatements(queryInterface, transaction, downStatements),
};
