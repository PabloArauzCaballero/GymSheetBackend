import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { EquipmentModule } from '../equipment/equipment.module';
import { MediaModule } from '../media/media.module';
import {
  ExerciseMediaController,
  ExerciseMediaManagementController,
} from './exercise-media.controller';
import { ExerciseMediaModel } from './exercise-media.model';
import { ExerciseMediaRepository } from './exercise-media.repository';
import { ExerciseMediaService } from './exercise-media.service';
import { EquipmentInferenceService } from './equipment-inference.service';
import { ExerciseEquipmentModel } from './exercise-equipment.model';
import { ExerciseModel } from './exercise.model';
import { ExerciseVideoRefModel } from './videos/exercise-video-ref.model';
import {
  AdminExerciseVideosController,
  ExerciseVideoProposalsController,
} from './videos/exercise-videos.controller';
import { ExerciseVideosService } from './videos/exercise-videos.service';
import { YoutubeOembedClient } from './videos/youtube-oembed.client';
import {
  AdminExercisesController,
  ExercisesController,
  UserExercisesController,
} from './exercises.controller';
import { ExercisesRepository } from './exercises.repository';
import { ExercisesService } from './exercises.service';
import { PersonalExerciseMediaRelease } from './personal-exercise-media-release';
import { ExercisesDatasetClient } from './import/exercises-dataset.client';
import { ExercisesDatasetController } from './import/exercises-dataset.controller';
import { ExercisesDatasetRepository } from './import/exercises-dataset.repository';
import { ExercisesDatasetService } from './import/exercises-dataset.service';
import { UserExerciseModel } from './user-exercise.model';
import { ExerciseMuscleModel } from './muscles/exercise-muscle.model';
import { ExerciseRatingModel } from './muscles/exercise-rating.model';
import { MuscleGroupModel } from './muscles/muscle-group.model';
import { MuscleModel } from './muscles/muscle.model';
import { UserExercisePreferenceModel } from './muscles/user-exercise-preference.model';
import { MusclesService } from './muscles/muscles.service';
import {
  ExerciseMusclesController,
  ExercisePreferencesController,
  MuscleGroupsController,
  MusclesCatalogController,
} from './muscles/muscles.controller';

import { ExerciseLikeModel } from '../community/exercise-like.model';
import { ExerciseCommunityRepository } from './exercise-community.repository';
import { ExerciseCommunityService } from './exercise-community.service';

@Module({
  imports: [
    EquipmentModule,
    // Da acceso al proveedor de almacenamiento (MinIO/local) para subir
    // demostraciones de ejercicio bajo `ejercicios/<id>/` (or, for a personal
    // exercise, under its owner's `users/<id>/ejercicios/<id>/`).
    MediaModule,
    SequelizeModule.forFeature([
      ExerciseModel,
      ExerciseEquipmentModel,
      UserExerciseModel,
      ExerciseMediaModel,
      ExerciseVideoRefModel,
      MuscleGroupModel,
      MuscleModel,
      ExerciseMuscleModel,
      ExerciseRatingModel,
      UserExercisePreferenceModel,
      ExerciseLikeModel,
    ]),
  ],
  controllers: [
    ExercisesController,
    AdminExercisesController,
    UserExercisesController,
    ExerciseMediaController,
    ExerciseMediaManagementController,
    ExerciseVideoProposalsController,
    AdminExerciseVideosController,
    ExercisesDatasetController,
    MuscleGroupsController,
    MusclesCatalogController,
    ExerciseMusclesController,
    ExercisePreferencesController,
  ],
  providers: [
    ExercisesRepository,
    ExerciseCommunityRepository,
    ExerciseCommunityService,
    ExercisesService,
    EquipmentInferenceService,
    ExerciseMediaRepository,
    ExerciseMediaService,
    ExerciseVideosService,
    YoutubeOembedClient,
    PersonalExerciseMediaRelease,
    ExercisesDatasetClient,
    ExercisesDatasetRepository,
    ExercisesDatasetService,
    MusclesService,
  ],
  exports: [
    ExerciseCommunityService,
    ExercisesService,
    ExercisesRepository,
    ExerciseMediaRepository,
    ExercisesDatasetService,
    ExerciseVideosService,
  ],
})
export class ExercisesModule {}
