import { Injectable, Logger } from "@nestjs/common";
import { env } from "../../../config/env";
import { sleep } from "../../../workers/worker-loop";
import { ExerciseVideosService } from "./exercise-videos.service";

/** Revisa periódicamente que los vídeos aprobados sigan reproduciéndose; marca BROKEN los que no. */
@Injectable()
export class ExerciseVideosVerifyRunner {
  private readonly logger = new Logger(ExerciseVideosVerifyRunner.name);

  constructor(private readonly videos: ExerciseVideosService) {}

  async run(signal: AbortSignal): Promise<void> {
    this.logger.log({ event: "worker.started", worker: "exercise-videos-verify" });
    while (!signal.aborted) {
      try {
        const result = await this.videos.verifyApprovedBatch(
          env.EXERCISE_VIDEOS_VERIFY_BATCH_SIZE,
          env.EXERCISE_VIDEOS_RECHECK_AFTER_HOURS * 3_600_000,
        );
        if (result.examined > 0) this.logger.log({ event: "exercise_videos.verify_batch", ...result });
      } catch (error: unknown) {
        this.logger.error({
          event: "exercise_videos.verify_failed",
          errorName: error instanceof Error ? error.name : "UnknownError",
          errorMessage: error instanceof Error ? error.message : "Unknown error",
        });
      }
      await sleep(env.EXERCISE_VIDEOS_VERIFY_INTERVAL_MS, signal);
    }
    this.logger.log({ event: "worker.stopped", worker: "exercise-videos-verify" });
  }
}
