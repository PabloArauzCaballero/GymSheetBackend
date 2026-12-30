import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { existsSync, readFileSync } from "fs";
import { resolve } from "path";
import { videoSeedManifestSchema } from "../modules/exercises/videos/exercise-videos.schemas";
import { ExerciseVideosSeedService } from "../modules/exercises/videos/exercise-videos-seed.service";
import { readFlag } from "./exercise-media-command.shared";
import { ExerciseVideosWorkerModule } from "./exercise-videos-worker.module";

/**
 * Siembra propuestas de vídeo (estado PROPOSED) desde un manifiesto JSON.
 *
 *   yarn db:videos:seed --file=videos.json            # simulación: verifica con oEmbed, no escribe
 *   yarn db:videos:seed --file=videos.json --apply    # crea las propuestas
 *
 * Formato: { "proposals": [{ "exercise": "Sentadilla", "video": "<id o URL>", "language": "es" }] }.
 * Nada se muestra en las apps hasta que se aprueba en la consola de administración.
 */
async function run(): Promise<void> {
  const argv = process.argv.slice(2);
  const file = readFlag(argv, "file");
  const apply = argv.includes("--apply");
  if (!file) throw new Error("Indica --file=<manifiesto.json>.");
  const path = resolve(file);
  if (!existsSync(path)) throw new Error(`No existe ${path}.`);
  const manifest = videoSeedManifestSchema.parse(JSON.parse(readFileSync(path, "utf8")));

  const application = await NestFactory.createApplicationContext(ExerciseVideosWorkerModule, {
    logger: ["error", "warn", "log"],
  });
  try {
    const report = await application.get(ExerciseVideosSeedService).seed(manifest, { apply });
    Logger.log({ event: apply ? "exercise_videos.seed.completed" : "exercise_videos.seed.dry_run", ...report }, "ExerciseVideosSeed");
  } finally {
    await application.close();
  }
}

run().catch((error: unknown) => {
  Logger.error(
    {
      event: "exercise_videos.seed.failed",
      errorName: error instanceof Error ? error.name : "UnknownError",
      errorMessage: error instanceof Error ? error.message : "Unknown error",
    },
    error instanceof Error ? error.stack : undefined,
    "ExerciseVideosSeed",
  );
  process.exitCode = 1;
});
