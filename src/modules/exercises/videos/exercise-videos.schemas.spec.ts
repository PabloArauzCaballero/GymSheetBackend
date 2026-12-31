import { proposeExerciseVideoSchema, videoSeedManifestSchema } from "./exercise-videos.schemas";

describe("proposeExerciseVideoSchema", () => {
  it("normaliza una URL pegada al id de 11 caracteres", () => {
    const parsed = proposeExerciseVideoSchema.parse({ video: "https://youtu.be/dQw4w9WgXcQ", language: "es" });
    expect(parsed.video).toBe("dQw4w9WgXcQ");
  });

  it("rechaza URLs ajenas, idiomas fuera de es|en, campos extra y finales anteriores al inicio", () => {
    expect(proposeExerciseVideoSchema.safeParse({ video: "https://evil.test/x", language: "es" }).success).toBe(false);
    expect(proposeExerciseVideoSchema.safeParse({ video: "dQw4w9WgXcQ", language: "fr" }).success).toBe(false);
    expect(proposeExerciseVideoSchema.safeParse({ video: "dQw4w9WgXcQ", language: "es", status: "APPROVED" }).success).toBe(false);
    expect(
      proposeExerciseVideoSchema.safeParse({ video: "dQw4w9WgXcQ", language: "en", startSeconds: 30, endSeconds: 10 }).success,
    ).toBe(false);
  });
});

describe("videoSeedManifestSchema", () => {
  it("exige al menos una propuesta y valida cada id", () => {
    expect(videoSeedManifestSchema.safeParse({ proposals: [] }).success).toBe(false);
    expect(
      videoSeedManifestSchema.safeParse({ proposals: [{ exercise: "Sentadilla", video: "nope", language: "es" }] }).success,
    ).toBe(false);
    expect(
      videoSeedManifestSchema.safeParse({ proposals: [{ exercise: "Sentadilla", video: "dQw4w9WgXcQ", language: "es" }] }).success,
    ).toBe(true);
  });
});
