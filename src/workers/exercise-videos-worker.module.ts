import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module";
import { ExercisesModule } from "../modules/exercises/exercises.module";
import { ExerciseVideosSeedService } from "../modules/exercises/videos/exercise-videos-seed.service";
import { ExerciseVideosVerifyRunner } from "../modules/exercises/videos/exercise-videos.runner";

/** Contexto sin HTTP para el job de verificación de vídeos y el comando de siembra. */
@Module({
  imports: [DatabaseModule, ExercisesModule],
  providers: [ExerciseVideosVerifyRunner, ExerciseVideosSeedService],
})
export class ExerciseVideosWorkerModule {}
