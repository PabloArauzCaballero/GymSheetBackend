import { z } from "zod";
import { EXERCISE_VIDEO_STATUSES } from "./exercise-video-ref.model";
import { parseYoutubeVideoId } from "./youtube";

const videoSource = z
  .string()
  .trim()
  .min(11)
  .max(200)
  .transform((value, ctx) => {
    const id = parseYoutubeVideoId(value);
    if (!id) ctx.addIssue({ code: "custom", message: "No es un vídeo de YouTube válido." });
    return id ?? z.NEVER;
  });

const seconds = z.number().int().min(0).max(86400);

/** Cuerpo de `POST /exercises/:id/video-proposals`. */
export const proposeExerciseVideoSchema = z
  .object({
    video: videoSource,
    language: z.enum(["es", "en"]),
    startSeconds: seconds.optional(),
    endSeconds: seconds.optional(),
  })
  .strict()
  .refine((v) => v.endSeconds === undefined || v.endSeconds > (v.startSeconds ?? 0), {
    message: "El final debe ser posterior al inicio.",
    path: ["endSeconds"],
  });
export type ProposeExerciseVideoInput = z.infer<typeof proposeExerciseVideoSchema>;

export const listExerciseVideosQuerySchema = z
  .object({
    status: z.enum(EXERCISE_VIDEO_STATUSES).default("PROPOSED"),
    limit: z.coerce.number().int().min(1).max(100).default(30),
    cursor: z.string().max(200).optional(),
  })
  .strict();
export type ListExerciseVideosQuery = z.infer<typeof listExerciseVideosQuerySchema>;

export const approveExerciseVideoSchema = z
  .object({ priority: z.number().int().min(0).max(1000).optional() })
  .strict();
export type ApproveExerciseVideoInput = z.infer<typeof approveExerciseVideoSchema>;

export const rejectExerciseVideoSchema = z
  .object({ reason: z.string().trim().max(300).optional() })
  .strict();
export type RejectExerciseVideoInput = z.infer<typeof rejectExerciseVideoSchema>;

/** Manifiesto de `yarn db:videos:seed`: propuestas de curación. */
export const videoSeedManifestSchema = z
  .object({
    proposals: z
      .array(
        z
          .object({
            /** Nombre exacto del ejercicio global (`nombre` o `nombreEs`) o su id. */
            exercise: z.string().trim().min(1).max(160),
            video: videoSource,
            language: z.enum(["es", "en"]),
            startSeconds: seconds.optional(),
            endSeconds: seconds.optional(),
            priority: z.number().int().min(0).max(1000).optional(),
          })
          .strict(),
      )
      .min(1)
      .max(2000),
  })
  .strict();
export type VideoSeedManifest = z.infer<typeof videoSeedManifestSchema>;
