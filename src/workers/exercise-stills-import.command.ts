import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { existsSync, readFileSync } from 'fs';
import { join, resolve } from 'path';
import { exerciseStillsManifestSchema } from '../modules/media/exercise-stills';
import { ExerciseStillsService } from '../modules/media/exercise-stills.service';
import { readFlag } from './exercise-media-command.shared';
import { MediaMaintenanceModule } from './media-maintenance.module';

/**
 * Láminas de ejercicio con licencia VERIFICADA (E02). Idempotente.
 *
 *   yarn db:media:exercise-stills --dir=entrega            # simulación
 *   yarn db:media:exercise-stills --dir=entrega --apply    # carga real
 *
 * La carpeta contiene `manifiesto.json` (ver `exercise-stills.ts`: exige
 * license, attribution, licenseUrl y licenseVerified=true) y los JPEG. Sin
 * `--apply` informa y no escribe. Reemplaza a `db:media:laminas-abiertas`, que
 * ya no carga nada de free-exercise-db (licencia sin verificar, E03).
 */
async function run(): Promise<void> {
  const argv = process.argv.slice(2);
  const dir = readFlag(argv, 'dir');
  const apply = argv.includes('--apply');
  if (!dir) throw new Error('Indica --dir=<carpeta de la entrega>.');
  const folder = resolve(dir);
  const manifestPath = join(folder, 'manifiesto.json');
  if (!existsSync(manifestPath)) throw new Error(`No existe ${manifestPath}.`);
  const manifest = exerciseStillsManifestSchema.parse(JSON.parse(readFileSync(manifestPath, 'utf8')));

  const application = await NestFactory.createApplicationContext(MediaMaintenanceModule, {
    logger: ['error', 'warn', 'log'],
  });
  try {
    const result = await application
      .get(ExerciseStillsService)
      .apply(manifest, (archivo) => readFileSync(join(folder, archivo)), { apply });
    Logger.log({ event: apply ? 'media.exercise_stills.completed' : 'media.exercise_stills.dry_run', ...result }, 'ExerciseStillsImport');
  } finally {
    await application.close();
  }
}

run().catch((error: unknown) => {
  Logger.error(
    {
      event: 'media.exercise_stills.failed',
      errorName: error instanceof Error ? error.name : 'UnknownError',
      errorMessage: error instanceof Error ? error.message : 'Unknown error',
    },
    error instanceof Error ? error.stack : undefined,
    'ExerciseStillsImport',
  );
  process.exitCode = 1;
});
