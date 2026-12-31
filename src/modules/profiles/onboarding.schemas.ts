import { z } from "zod";
import { FitnessGoal } from "../../common/enums/domain.enums";

export const onboardingProfileSchema = z.object({
  weight: z.number().positive().max(1000),
  weightUnit: z.enum(["KG", "LB"]),
  height: z.number().positive().max(300),
  heightUnit: z.enum(["CM", "IN"]),
  measuredOn: z.string().date(),
  idempotencyKey: z.string().trim().min(8).max(120).optional(),
});

export const onboardingGoalsSchema = z.object({
  primaryGoal: z.nativeEnum(FitnessGoal),
});

/** Zonas con limitación (lista cerrada, sin texto libre). Datos de salud: exigen consentimiento. */
export const ONBOARDING_LIMITATION_CODES = [
  "RODILLA",
  "HOMBRO",
  "ESPALDA_BAJA",
  "CUELLO",
  "MUNECA",
  "CODO",
  "CADERA",
  "CARDIOVASCULAR",
  "EMBARAZO",
  "POSTOPERATORIO",
] as const;
export const ONBOARDING_FOCUS_MUSCLES = [
  "CHEST",
  "BACK",
  "SHOULDERS",
  "BICEPS",
  "TRICEPS",
  "QUADS",
  "HAMSTRINGS",
  "GLUTES",
  "CALVES",
  "CORE",
] as const;

export const onboardingPreferencesSchema = z.object({
  experienceLevel: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED"]),
  weeklyFrequency: z.number().int().min(1).max(7),
  trainingLocation: z.enum(["GYM", "HOME", "OUTDOORS", "MIXED"]),
  trainingPreferences: z.array(z.string().trim().min(1).max(80)).max(20),
  physicalConsiderations: z.string().trim().max(2000).nullable().optional(),
  /** Separate health consent: only needed when `physicalConsiderations` is sent. */
  consentHealth: z.boolean(),
  /** Version of the health consent text shown; defaults to the current one. */
  consentHealthVersion: z.string().trim().min(1).max(20).optional(),
  consentData: z.boolean(),
  /** Opcionales (Repi, F3): las apps instaladas no los envían. */
  sessionMinutes: z.number().int().min(15).max(180).nullable().optional(),
  limitations: z.array(z.enum(ONBOARDING_LIMITATION_CODES)).max(10).nullable().optional(),
  focusMuscles: z.array(z.enum(ONBOARDING_FOCUS_MUSCLES)).max(3).nullable().optional(),
  sport: z.string().trim().min(1).max(60).nullable().optional(),
  // 0 = lunes ... 6 = domingo. El motor usa Weekday 1-7 (lunes = 1): quien lo consuma suma 1.
  daysAvailable: z.array(z.number().int().min(0).max(6)).max(7).nullable().optional(),
});

export const onboardingEquipmentSchema = z.object({
  availableEquipment: z.array(z.string().trim().min(1).max(80)).max(50),
});

/** Optional "Conocer" step: never blocks completing onboarding. */
export const ONBOARDING_SOCIAL_STEP_STATES = ["PENDING", "DONE", "SKIPPED"] as const;
export type OnboardingSocialStepState =
  (typeof ONBOARDING_SOCIAL_STEP_STATES)[number];

export const onboardingSocialStepSchema = z.object({
  action: z.enum(["DONE", "SKIP"]),
});

export const bodyMeasurementSchema = z.object({
  weight: z.number().positive().max(1000),
  unit: z.enum(["KG", "LB"]),
  measuredOn: z.string().date(),
  idempotencyKey: z.string().trim().min(8).max(120).optional(),
});

export type OnboardingProfileInput = z.infer<typeof onboardingProfileSchema>;
export type OnboardingGoalsInput = z.infer<typeof onboardingGoalsSchema>;
export type OnboardingPreferencesInput = z.infer<
  typeof onboardingPreferencesSchema
>;
export type OnboardingEquipmentInput = z.infer<
  typeof onboardingEquipmentSchema
>;
export type OnboardingSocialStepInput = z.infer<
  typeof onboardingSocialStepSchema
>;
export type BodyMeasurementInput = z.infer<typeof bodyMeasurementSchema>;
