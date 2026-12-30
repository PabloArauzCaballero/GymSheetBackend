import { ExerciseVideosVerifyRunner } from "../modules/exercises/videos/exercise-videos.runner";
import { ExerciseVideosWorkerModule } from "./exercise-videos-worker.module";
import { bootstrapWorker, reportWorkerBootstrapError } from "./worker-bootstrap";

void bootstrapWorker(ExerciseVideosWorkerModule, ExerciseVideosVerifyRunner).catch(
  reportWorkerBootstrapError,
);
