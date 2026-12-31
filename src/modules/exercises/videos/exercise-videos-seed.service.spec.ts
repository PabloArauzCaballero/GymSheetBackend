import { ConflictException, UnprocessableEntityException } from "@nestjs/common";
import { ExerciseVideosSeedService } from "./exercise-videos-seed.service";
import { AMBIGUOUS_EXERCISE, ExerciseVideosService } from "./exercise-videos.service";
import { VideoSeedManifest } from "./exercise-videos.schemas";

const manifest = (names: string[]): VideoSeedManifest => ({
  proposals: names.map((exercise) => ({ exercise, video: "dQw4w9WgXcQ", language: "es" as const })),
});

function build(videos: Partial<Record<keyof ExerciseVideosService, jest.Mock>>) {
  return new ExerciseVideosSeedService(videos as unknown as ExerciseVideosService);
}

describe("ExerciseVideosSeedService", () => {
  it("sin apply solo verifica y nunca escribe", async () => {
    const createVerifiedProposal = jest.fn();
    const service = build({
      findGlobalExerciseByName: jest.fn().mockResolvedValue({ id: "e1" }),
      assertVerifiable: jest.fn().mockResolvedValue(undefined),
      createVerifiedProposal,
    });
    const report = await service.seed(manifest(["Sentadilla"]), { apply: false });
    expect(report).toMatchObject({ total: 1, wouldCreate: 1, created: 0 });
    expect(createVerifiedProposal).not.toHaveBeenCalled();
  });

  it("con apply crea en PROPOSED sin proponente y clasifica los fallos", async () => {
    const createVerifiedProposal = jest
      .fn()
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new ConflictException())
      .mockRejectedValueOnce(new UnprocessableEntityException());
    const service = build({
      findGlobalExerciseByName: jest
        .fn()
        .mockResolvedValueOnce({ id: "e1" })
        .mockResolvedValueOnce({ id: "e2" })
        .mockResolvedValueOnce({ id: "e3" })
        .mockResolvedValueOnce(null),
      createVerifiedProposal,
    });
    const report = await service.seed(manifest(["A", "B", "C", "D"]), { apply: true });
    expect(createVerifiedProposal).toHaveBeenCalledWith("e1", expect.anything(), null);
    expect(report).toMatchObject({ created: 1, duplicates: 1, exerciseNotFound: ["D"] });
    expect(report.rejectedByYoutube).toHaveLength(1);
  });

  it("no crea la propuesta si el nombre es ambiguo y lo lista en ambiguous", async () => {
    const createVerifiedProposal = jest.fn();
    const service = build({
      findGlobalExerciseByName: jest.fn().mockResolvedValue(AMBIGUOUS_EXERCISE),
      createVerifiedProposal,
    });
    const report = await service.seed(manifest(["Curl"]), { apply: true });
    expect(report).toMatchObject({ ambiguous: ["Curl"], created: 0 });
    expect(createVerifiedProposal).not.toHaveBeenCalled();
  });
});
