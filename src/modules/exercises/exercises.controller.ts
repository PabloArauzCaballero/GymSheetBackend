import { Body, Controller, Delete, Get, Headers, HttpStatus, Param, Patch, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { enginePoolEtag, matchesIfNoneMatch } from './engine-pool';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums/domain.enums';
import { UuidParamPipe } from '../../common/pipes/uuid-param.pipe';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AuthenticatedUser } from '../../common/types/auth-context.types';
import { ExerciseCommunityService } from './exercise-community.service';
import { ExercisesService } from './exercises.service';
import {
  CreateGlobalExerciseInput,
  CreatePersonalExerciseInput,
  EquipmentSuggestionQuery,
  ExerciseFilterInput,
  ExerciseShortcutsInput,
  UpdateExerciseInput,
  createGlobalExerciseSchema,
  createPersonalExerciseSchema,
  equipmentSuggestionQuerySchema,
  exerciseFilterSchema,
  exerciseShortcutsSchema,
  updateExerciseSchema,
} from './exercises.schemas';

@Controller('exercises')
export class ExercisesController {
  constructor(
    private readonly exercisesService: ExercisesService,
    private readonly communityService: ExerciseCommunityService,
  ) {}

  @Get()
  listExercises(
    @CurrentUser() authenticatedUser: AuthenticatedUser,
    @Query(new ZodValidationPipe(exerciseFilterSchema)) filters: ExerciseFilterInput,
  ) {
    return this.exercisesService.listVisibleForUser(authenticatedUser.id, filters);
  }

  /** Recientes, más usados y populares para el buscador vacío (D8). Antes de `:id`. */
  @Get('shortcuts')
  listShortcuts(
    @CurrentUser() authenticatedUser: AuthenticatedUser,
    @Query(new ZodValidationPipe(exerciseShortcutsSchema)) query: ExerciseShortcutsInput,
  ) {
    return this.exercisesService.listShortcuts(authenticatedUser.id, query.limit);
  }

  /**
   * Pool curado del motor de rutinas de Repi (F3): ejercicios con sus rasgos de
   * entrenamiento y el id real del catálogo. Cambia solo al re-sembrar, así que
   * el cliente lo cachea con ETag (`If-None-Match` → 304). Antes de `:id`.
   */
  @Get('engine-pool')
  async getEnginePool(
    @Headers('if-none-match') ifNoneMatch: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const pool = await this.exercisesService.getEnginePool();
    const etag = enginePoolEtag(pool);
    response.setHeader('ETag', etag);
    response.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');
    if (matchesIfNoneMatch(ifNoneMatch, etag)) {
      response.status(HttpStatus.NOT_MODIFIED);
      return;
    }
    return pool;
  }

  /** Debe declararse antes de `:id`, o el parámetro capturaría "taxonomy". */
  @Get('taxonomy')
  listTaxonomy() {
    return this.exercisesService.listTaxonomy();
  }

  /**
   * Máquina que corresponde a un músculo, deducida del catálogo.
   *
   * Alimenta el formulario de ejercicio propio: se elige el músculo y la
   * pantalla ya puede mostrar con qué se entrena antes de guardar nada. Va
   * antes de `:id` por el mismo motivo que `taxonomy`.
   */
  @Get('equipment-suggestion')
  suggestEquipment(
    @Query(new ZodValidationPipe(equipmentSuggestionQuerySchema))
    query: EquipmentSuggestionQuery,
  ) {
    return this.exercisesService.getEquipmentSuggestion(query.muscle);
  }

  @Get(':id')
  getExercise(
    @CurrentUser() authenticatedUser: AuthenticatedUser,
    @Param('id', UuidParamPipe) exerciseId: string,
  ) {
    return this.exercisesService.getExerciseDetail(exerciseId, authenticatedUser.id);
  }

  /** Me gusta público (D7). Idempotente: repetirlo no cuenta dos veces. */
  @Post(':id/like')
  like(
    @CurrentUser() authenticatedUser: AuthenticatedUser,
    @Param('id', UuidParamPipe) exerciseId: string,
  ) {
    return this.communityService.setLike(authenticatedUser.id, exerciseId, true);
  }

  @Delete(':id/like')
  unlike(
    @CurrentUser() authenticatedUser: AuthenticatedUser,
    @Param('id', UuidParamPipe) exerciseId: string,
  ) {
    return this.communityService.setLike(authenticatedUser.id, exerciseId, false);
  }

  @Post('personal')
  createPersonalExercise(
    @CurrentUser() authenticatedUser: AuthenticatedUser,
    @Body(new ZodValidationPipe(createPersonalExerciseSchema))
    input: CreatePersonalExerciseInput,
  ) {
    return this.exercisesService.createPersonalExercise(authenticatedUser, input);
  }

  @Patch(':id')
  updatePersonalExercise(
    @CurrentUser() authenticatedUser: AuthenticatedUser,
    @Param('id', UuidParamPipe) exerciseId: string,
    @Body(new ZodValidationPipe(updateExerciseSchema)) input: UpdateExerciseInput,
  ) {
    return this.exercisesService.updatePersonalExercise(
      authenticatedUser,
      exerciseId,
      input,
    );
  }

  @Delete(':id')
  inactivatePersonalExercise(
    @CurrentUser() authenticatedUser: AuthenticatedUser,
    @Param('id', UuidParamPipe) exerciseId: string,
  ) {
    return this.exercisesService.inactivatePersonalExercise(
      authenticatedUser.id,
      exerciseId,
    );
  }
}

@Roles(UserRole.SYSTEM_ADMIN)
@Controller('admin/exercises/global')
export class AdminExercisesController {
  constructor(private readonly exercisesService: ExercisesService) {}

  @Post()
  createGlobalExercise(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(createGlobalExerciseSchema)) input: CreateGlobalExerciseInput,
  ) {
    return this.exercisesService.createGlobalExercise(actor, input);
  }

  @Patch(':id')
  updateGlobalExercise(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', UuidParamPipe) exerciseId: string,
    @Body(new ZodValidationPipe(updateExerciseSchema)) input: UpdateExerciseInput,
  ) {
    return this.exercisesService.updateGlobalExercise(actor, exerciseId, input);
  }

  @Delete(':id')
  inactivateGlobalExercise(@Param('id', UuidParamPipe) exerciseId: string) {
    return this.exercisesService.inactivateGlobalExercise(exerciseId);
  }
}

@Controller('user-exercises')
export class UserExercisesController {
  constructor(private readonly exercisesService: ExercisesService) {}

  @Get()
  listFavorites(@CurrentUser() authenticatedUser: AuthenticatedUser) {
    return this.exercisesService.listFavorites(authenticatedUser.id);
  }

  @Post(':exerciseId')
  addFavorite(
    @CurrentUser() authenticatedUser: AuthenticatedUser,
    @Param('exerciseId', UuidParamPipe) exerciseId: string,
  ) {
    return this.exercisesService.addFavorite(authenticatedUser.id, exerciseId);
  }

  @Delete(':exerciseId')
  removeFavorite(
    @CurrentUser() authenticatedUser: AuthenticatedUser,
    @Param('exerciseId', UuidParamPipe) exerciseId: string,
  ) {
    return this.exercisesService.removeFavorite(authenticatedUser.id, exerciseId);
  }
}
