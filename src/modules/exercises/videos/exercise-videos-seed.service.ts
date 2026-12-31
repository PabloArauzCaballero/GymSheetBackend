import { Injectable } from "@nestjs/common";
import { ConflictException, HttpException } from "@nestjs/common";
import { VideoSeedManifest } from "./exercise-videos.schemas";
import { AMBIGUOUS_EXERCISE, ExerciseVideosService } from "./exercise-videos.service";

export type VideoSeedReport = {
  total: number;
  created: number;
  wouldCreate: number;
  duplicates: number;
  exerciseNotFound: string[];
  ambiguous: string[];
  rejectedByYoutube: string[];
  errors: string[];
};

/**
 * Lee propuestas de curación de un manifiesto y las deja en `PROPOSED`.
 * Seguro por defecto: sin `apply` verifica contra oEmbed pero no escribe.
 * Idempotente por (ejercicio, vídeo).
 */
@Injectable()
export class ExerciseVideosSeedService {
  constructor(private readonly videos: ExerciseVideosService) {}

  async seed(manifest: VideoSeedManifest, options: { apply: boolean }): Promise<VideoSeedReport> {
    const report: VideoSeedReport = {
      total: manifest.proposals.length,
      created: 0,
      wouldCreate: 0,
      duplicates: 0,
      exerciseNotFound: [],
      ambiguous: [],
      rejectedByYoutube: [],
      errors: [],
    };
    for (const proposal of manifest.proposals) {
      const exercise = await this.videos.findGlobalExerciseByName(proposal.exercise);
      if (!exercise) {
        report.exerciseNotFound.push(proposal.exercise);
        continue;
      }
      if (exercise === AMBIGUOUS_EXERCISE) {
        report.ambiguous.push(proposal.exercise);
        continue;
      }
      try {
        if (options.apply) {
          await this.videos.createVerifiedProposal(exercise.id, proposal, null);
          report.created += 1;
        } else {
          await this.videos.assertVerifiable(proposal.video);
          report.wouldCreate += 1;
        }
      } catch (error: unknown) {
        if (error instanceof ConflictException) report.duplicates += 1;
        else if (error instanceof HttpException && error.getStatus() === 422) report.rejectedByYoutube.push(`${proposal.exercise} (${proposal.video})`);
        else report.errors.push(`${proposal.exercise} (${proposal.video}): ${error instanceof Error ? error.name : "error"}`);
      }
    }
    return report;
  }
}
