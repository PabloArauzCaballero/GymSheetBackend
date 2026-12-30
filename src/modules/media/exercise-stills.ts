import { z } from 'zod';
import { UNVERIFIED_FREE_EXERCISE_DB_LICENSE } from './exercise-media-license';

/**
 * Manifiesto de la entrega de láminas de ejercicio con licencia verificada (E02).
 *
 * Sustituye a la carga desde `free-exercise-db` (E03): nada entra sin `license`,
 * `attribution`, `licenseUrl` y `licenseVerified: true`. El comando no descarga
 * ni procesa imágenes; valida el SHA-256 de cada archivo y lo guarda. Quien
 * prepara la entrega es quien responde de que la licencia está comprobada
 * (autoría del repositorio, términos de uso, fecha de revisión en `reviewNote`).
 */
export const exerciseStillsManifestSchema = z
  .object({
    /** Origen legible: `owner/repo`, URL del conjunto o «Láminas propias REPP». */
    source: z.string().trim().min(1).max(200),
    /** Quién debe figurar como autor. */
    attribution: z.string().trim().min(1).max(200),
    /** Texto de la licencia: «CC BY 4.0», «Propia (REPP)», … */
    license: z
      .string()
      .trim()
      .min(1)
      .max(160)
      .refine((value) => !/sin verificar|unverified|unknown/iu.test(value), 'La licencia no puede estar sin verificar.')
      .refine((value) => value !== UNVERIFIED_FREE_EXERCISE_DB_LICENSE, 'La licencia no puede estar sin verificar.'),
    licenseUrl: z.string().url().max(300),
    /** Debe ser literalmente `true`: es la firma de quien comprobó la licencia. */
    licenseVerified: z.literal(true),
    /** Cómo y cuándo se verificó (autoría, términos, fecha). */
    reviewNote: z.string().trim().min(10).max(500),
    stills: z
      .array(
        z
          .object({
            /** `external_id` del ejercicio en el catálogo. */
            exerciseExternalId: z.string().trim().min(1).max(60),
            /** Nombre exacto del catálogo: si no coincide, la carga falla. */
            exerciseName: z.string().trim().min(1).max(200),
            /** `external_id` de la fila de medio; clave de idempotencia junto al ejercicio. */
            externalId: z.string().trim().min(1).max(180),
            file: z
              .string()
              .trim()
              .min(1)
              .max(200)
              .regex(/^[A-Za-z0-9._-]+$/u, 'Solo un nombre de archivo, sin carpetas.'),
            sha256: z.string().regex(/^[0-9a-f]{64}$/u),
            sourceUrl: z.string().url().max(400).optional(),
          })
          .strict(),
      )
      .min(1)
      .max(2000),
  })
  .strict();

export type ExerciseStillsManifest = z.infer<typeof exerciseStillsManifestSchema>;
