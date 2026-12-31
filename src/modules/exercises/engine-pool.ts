import { createHash } from "node:crypto";
import { z } from "zod";

export const POOL_PATTERNS = [
  "squat", "hinge", "lunge", "hip_extension", "knee_extension", "knee_flexion", "hip_abduction",
  "hip_adduction", "calf", "horizontal_push", "vertical_push", "chest_fly", "horizontal_pull",
  "vertical_pull", "rear_delt", "lateral_raise", "front_raise", "shrug", "elbow_flexion",
  "elbow_extension", "core_flexion", "core_stability", "core_rotation",
] as const;
export const POOL_MUSCLES = [
  "chest", "back", "shoulders", "biceps", "triceps", "quads", "hamstrings", "glutes", "calves", "core",
] as const;
const JOINTS = ["knee", "shoulder", "lowBack", "elbow", "wrist", "neck", "hip"] as const;

/** Una fila curada del pool del motor de rutinas (misma forma en el cliente: `@gymsheet/routine-engine`). */
export const poolExerciseSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().min(1).max(160),
  nameEs: z.string().min(1).max(160),
  pattern: z.enum(POOL_PATTERNS),
  primary: z.enum(POOL_MUSCLES),
  secondary: z.array(z.enum(POOL_MUSCLES)).max(4),
  mechanics: z.enum(["compound", "isolation"]),
  equipment: z.array(z.string().min(1).max(40)).min(1).max(4),
  difficulty: z.number().int().min(1).max(3),
  // partialRecord: en zod 4 `record` con enum exige TODAS las articulaciones; el pool solo lista las que cargan el ejercicio.
  stress: z.partialRecord(z.enum(JOINTS), z.number().int().min(0).max(2)),
  unilateral: z.boolean(),
  tier: z.number().int().min(1).max(3),
});
export const poolFileSchema = z.object({
  version: z.string().min(1).max(32),
  source: z.string(),
  exercises: z.array(poolExerciseSchema).min(1),
});
export type PoolExerciseRow = z.infer<typeof poolExerciseSchema>;

/** ETag fuerte y estable del contenido (no depende del orden de claves de la base). */
export function enginePoolEtag(body: unknown): string {
  return `"${createHash("sha1").update(JSON.stringify(body)).digest("hex")}"`;
}

/** ¿Alguno de los ETag de `If-None-Match` coincide? (`*` también). */
export function matchesIfNoneMatch(header: string | undefined, etag: string): boolean {
  if (!header) return false;
  return header
    .split(",")
    .map((tag) => tag.trim().replace(/^W\//, ""))
    .some((tag) => tag === etag || tag === "*");
}
