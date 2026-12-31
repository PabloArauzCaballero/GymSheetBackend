import { Logger } from "@nestjs/common";
import { Sequelize } from "sequelize-typescript";
import { env } from "../config/env";
import { databaseModels } from "../database/models";
import {
  seedExerciseTrainingTraits,
  traitsCoverage,
} from "../database/seeders/exercise-training-traits.seed";

/**
 * Re-enlaza los rasgos de entrenamiento de Repi (F3) con el catalogo.
 *
 * Los rasgos se enlazan por nombre al sembrar; si el catalogo llega despues
 * (importacion, snapshot), el pool de `GET /exercises/engine-pool` queda vacio
 * hasta el siguiente arranque. Este comando es idempotente: ejecutalo al
 * terminar cualquier importacion del catalogo.
 *
 *   yarn db:traits:relink
 */
const logger = new Logger("ExerciseTraitsRelink");

async function run(): Promise<void> {
  const sequelize = new Sequelize({
    dialect: "postgres",
    host: env.DB_HOST,
    port: env.DB_PORT,
    database: env.DB_NAME,
    username: env.DB_USER,
    password: env.DB_PASSWORD,
    models: databaseModels,
    logging: false,
    dialectOptions: env.DB_SSL
      ? { ssl: { require: true, rejectUnauthorized: env.DB_SSL_REJECT_UNAUTHORIZED } }
      : {},
  });
  try {
    await sequelize.authenticate();
    const result = await sequelize.transaction((transaction) =>
      seedExerciseTrainingTraits(sequelize, transaction),
    );
    logger.log({
      event: "exercise_traits.relinked",
      total: result.total,
      matched: result.matched,
      coverage: Number(traitsCoverage(result).toFixed(3)),
    });
  } finally {
    await sequelize.close();
  }
}

void run().catch((error: unknown) => {
  logger.error({
    event: "exercise_traits.relink_failed",
    errorName: error instanceof Error ? error.name : "UnknownError",
    errorMessage: error instanceof Error ? error.message : "Unknown error",
  });
  process.exitCode = 1;
});
