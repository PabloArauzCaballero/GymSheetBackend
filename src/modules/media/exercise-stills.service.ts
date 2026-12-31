import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { createHash } from 'crypto';
import {
  ExerciseDataSource,
  ExerciseMediaProvider,
  ExerciseMediaStatus,
  ExerciseMediaType,
} from '../../common/enums/domain.enums';
import { ExerciseMediaModel } from '../exercises/exercise-media.model';
import { ExerciseModel } from '../exercises/exercise.model';
import { licenseRequiresAttribution } from './exercise-media-license';
import { ExerciseStillsManifest } from './exercise-stills';
import { HD_MIN_WIDTH, readJpegSize } from './hd-images';
import { MEDIA_STORAGE_PROVIDER, MediaStorageProvider } from './media-storage.port';

export interface ExerciseStillsResult {
  readonly total: number;
  readonly created: number;
  readonly updated: number;
  readonly unchanged: number;
  /** El ejercicio no está en este catálogo (otro entorno puede no tenerlo). */
  readonly missingExercise: number;
}

export type ExerciseStillReader = (file: string) => Buffer;

/**
 * Carga idempotente de láminas con licencia verificada (E02, reemplazo de E03).
 *
 * Todo o nada en la validación (SHA-256, JPEG legible, ancho nítido, nombre del
 * ejercicio) antes de subir nada: el almacén no borra. No desplaza al medio
 * principal existente (el vídeo): la lámina entra como secundaria. Idempotente
 * por (ejercicio, external_id) y SHA-256; sin `apply` solo informa.
 */
@Injectable()
export class ExerciseStillsService {
  private readonly logger = new Logger(ExerciseStillsService.name);

  constructor(
    @InjectModel(ExerciseModel) private readonly exercises: typeof ExerciseModel,
    @InjectModel(ExerciseMediaModel) private readonly media: typeof ExerciseMediaModel,
    @Inject(MEDIA_STORAGE_PROVIDER) private readonly storage: MediaStorageProvider,
  ) {}

  async apply(
    manifest: ExerciseStillsManifest,
    read: ExerciseStillReader,
    { apply }: { apply: boolean },
  ): Promise<ExerciseStillsResult> {
    // Defensa en profundidad: el esquema ya lo exige, pero el servicio también se llama sin él.
    if (manifest.licenseVerified !== true) {
      throw new Error('La licencia no está verificada: no se carga ninguna lámina.');
    }
    const files = manifest.stills.map((still) => {
      const buffer = read(still.file);
      if (createHash('sha256').update(buffer).digest('hex') !== still.sha256) {
        throw new Error(`${still.file}: el SHA-256 no coincide con el manifiesto.`);
      }
      const size = readJpegSize(buffer);
      if (!size) throw new Error(`${still.file}: no es un JPEG legible.`);
      if (size.width < HD_MIN_WIDTH) {
        throw new Error(`${still.file}: mide ${size.width} px de ancho; hacen falta al menos ${HD_MIN_WIDTH}.`);
      }
      return { ...still, buffer, ...size };
    });

    const found = await this.exercises.findAll({
      attributes: ['id', 'name', 'externalId'],
      where: {
        dataSource: ExerciseDataSource.EXERCISES_DATASET,
        externalId: files.map((file) => file.exerciseExternalId),
      },
    });
    const byExternalId = new Map(found.map((exercise) => [exercise.externalId, exercise]));
    for (const file of files) {
      const exercise = byExternalId.get(file.exerciseExternalId);
      if (exercise && exercise.name !== file.exerciseName) {
        throw new Error(
          `${file.exerciseExternalId}: el catálogo lo llama «${exercise.name}» y el manifiesto «${file.exerciseName}». No se carga nada.`,
        );
      }
    }

    const attributionRequired = licenseRequiresAttribution(manifest.license);
    const counters = { total: files.length, created: 0, updated: 0, unchanged: 0, missingExercise: 0 };
    for (const file of files) {
      const exercise = byExternalId.get(file.exerciseExternalId);
      if (!exercise) {
        counters.missingExercise += 1;
        continue;
      }
      const existing = await this.media.findOne({
        where: { exerciseId: exercise.id, externalId: file.externalId, mediaType: ExerciseMediaType.IMAGE },
      });
      if (existing && existing.checksumSha256 === file.sha256 && existing.status === ExerciseMediaStatus.ACTIVE) {
        counters.unchanged += 1;
        continue;
      }
      if (existing) counters.updated += 1;
      else counters.created += 1;
      if (!apply) continue;

      const stored = await this.storage.upload(
        { originalName: file.file, mimeType: 'image/jpeg', sizeBytes: file.buffer.byteLength, buffer: file.buffer },
        { category: 'ejercicios', exerciseId: exercise.id },
      );
      const attributes = {
        url: stored.url,
        mimeType: 'image/jpeg',
        width: file.width,
        height: file.height,
        checksumSha256: stored.checksumSha256,
        altText: `${exercise.name} exercise demonstration`.slice(0, 500),
        attribution: manifest.attribution,
        license: manifest.license,
        status: ExerciseMediaStatus.ACTIVE,
        metadata: {
          ...(existing?.metadata ?? {}),
          source: manifest.source,
          licenseUrl: manifest.licenseUrl,
          licenseVerified: true,
          attributionRequired,
          reviewNote: manifest.reviewNote,
          mirroredLocally: true,
          ...(file.sourceUrl ? { mirroredFrom: file.sourceUrl } : {}),
        },
      };
      if (existing) {
        await existing.update(attributes);
        continue;
      }
      const hasPrimary =
        (await this.media.count({ where: { exerciseId: exercise.id, isPrimary: true, status: ExerciseMediaStatus.ACTIVE } })) > 0;
      await this.media.create({
        ...attributes,
        exerciseId: exercise.id,
        mediaType: ExerciseMediaType.IMAGE,
        provider: ExerciseMediaProvider.EXTERNAL_URL,
        externalId: file.externalId,
        thumbnailUrl: null,
        isPrimary: !hasPrimary,
        sortOrder: hasPrimary ? 50 : 0,
        createdByUserId: null,
      });
    }
    this.logger.log({ event: apply ? 'media.exercise_stills.applied' : 'media.exercise_stills.dry_run', ...counters });
    return counters;
  }
}
