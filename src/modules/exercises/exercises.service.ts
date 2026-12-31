import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { QueryTypes, UniqueConstraintError } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { ExerciseStatus, ExerciseType } from '../../common/enums/domain.enums';
import { AuthenticatedUser } from '../../common/types/auth-context.types';
import { EquipmentRepository } from '../equipment/equipment.repository';
import {
  EquipmentInferenceService,
  MuscleEquipmentInference,
} from './equipment-inference.service';
import {
  ExercisePageResponse,
  ExerciseResponse,
  ExerciseShortcutsResponse,
  FavoriteExerciseResponse,
  mapExerciseToResponse,
  mapFavoriteToResponse,
} from './exercise.mapper';
import { ExerciseCommunityService } from './exercise-community.service';
import { ExerciseModel } from './exercise.model';
import {
  buildVocabulary,
  planSearch,
  SearchPlan,
  suggestCorrection,
  Vocabulary,
} from './exercise-search';
import { ExercisePageResult, ExercisesRepository } from './exercises.repository';
import { ExerciseVideosService } from './videos/exercise-videos.service';
import { PersonalExerciseMediaRelease } from './personal-exercise-media-release';
import {
  CreateGlobalExerciseInput,
  CreatePersonalExerciseInput,
  ExerciseFilterInput,
  ExerciseOrder,
  UpdateExerciseInput,
} from './exercises.schemas';

/** Cada cuánto se rehace el vocabulario de «¿Quisiste decir…?». El catálogo cambia poco. */
const VOCABULARY_TTL_MS = 10 * 60 * 1000;

/**
 * Alta ya resuelta contra la taxonomía, lista para persistir.
 *
 * `requiredEquipment` no está en el contrato de entrada porque no lo escribe
 * nadie: lo pone el servidor a partir del músculo.
 */
type ResolvedExerciseInput = CreateGlobalExerciseInput & {
  requiredEquipment?: string | null;
};

export type FavoriteMutationResponse = {
  id: string;
  ejercicioId: string;
  fechaSeleccion: Date;
};

type EnginePoolRow = {
  ejercicio_id: string;
  pool_key: string;
  nombre: string;
  name_es: string;
  movement_pattern: string;
  mechanics: string;
  primary_muscle: string;
  secondary_muscles: string[];
  equipment_tags: string[];
  difficulty: number;
  joint_stress: Record<string, number>;
  unilateral: boolean;
  tier: number;
  pool_version: string;
};

export type EnginePoolItem = {
  id: string;
  key: string;
  name: string;
  nameEs: string;
  pattern: string;
  primary: string;
  secondary: string[];
  mechanics: string;
  equipment: string[];
  difficulty: number;
  stress: Record<string, number>;
  unilateral: boolean;
  tier: number;
};

@Injectable()
export class ExercisesService {
  constructor(
    private readonly exercisesRepository: ExercisesRepository,
    private readonly equipmentRepository: EquipmentRepository,
    private readonly equipmentInference: EquipmentInferenceService,
    private readonly sequelize: Sequelize,
    private readonly community: ExerciseCommunityService,
    private readonly personalMedia: PersonalExerciseMediaRelease,
    private readonly videos: ExerciseVideosService,
  ) {}

  /** Pool del motor de rutinas: rasgos sembrados + id real, solo ejercicios activos y visibles. */
  async getEnginePool(): Promise<{ version: string; exercises: EnginePoolItem[] }> {
    const rows = await this.sequelize.query<EnginePoolRow>(
      `SELECT t.ejercicio_id, t.pool_key, e.nombre, COALESCE(t.name_es, e.nombre_es, e.nombre) AS name_es,
              t.movement_pattern, t.mechanics, t.primary_muscle, t.secondary_muscles, t.equipment_tags,
              t.difficulty, t.joint_stress, t.unilateral, t.tier, t.pool_version
         FROM training.exercise_training_traits t
         JOIN public.ejercicios e ON e.id = t.ejercicio_id
        WHERE e.estado = :active AND e.estado_moderacion = 'VISIBLE' AND e.created_by_usuario_id IS NULL
        ORDER BY t.pool_key ASC`,
      { type: QueryTypes.SELECT, replacements: { active: ExerciseStatus.ACTIVE } },
    );
    return {
      version: rows[0]?.pool_version ?? 'empty',
      exercises: rows.map((row) => ({
        id: row.ejercicio_id,
        key: row.pool_key,
        name: row.nombre,
        nameEs: row.name_es,
        pattern: row.movement_pattern,
        primary: row.primary_muscle,
        secondary: row.secondary_muscles,
        mechanics: row.mechanics,
        equipment: row.equipment_tags,
        difficulty: row.difficulty,
        stress: row.joint_stress,
        unilateral: row.unilateral,
        tier: row.tier,
      })),
    };
  }

  /** Qué máquina corresponde a un músculo, según el catálogo. */
  getEquipmentSuggestion(muscleCode: string): Promise<MuscleEquipmentInference> {
    return this.equipmentInference.inferForMuscle(muscleCode);
  }

  /**
   * Agrupa la taxonomía plana del repositorio en el árbol que la navegación
   * necesita: partes del cuerpo, y dentro de cada una sus músculos objetivo.
   */
  async listTaxonomy() {
    const [rows, images] = await Promise.all([
      this.exercisesRepository.listTaxonomy(),
      this.exercisesRepository.listTaxonomyImages(),
    ]);
    const imageByMuscle = new Map(
      images.map((row) => [`${row.bodyPart}|${row.targetMuscle}`, row.imageUrl]),
    );

    type Muscle = {
      targetMuscle: string;
      total: number;
      imageUrl: string | null;
    };
    type Group = {
      bodyPart: string;
      total: number;
      imageUrl: string | null;
      muscles: Muscle[];
    };
    const byBodyPart = new Map<string, Group>();
    for (const row of rows) {
      const entry = byBodyPart.get(row.bodyPart) ?? {
        bodyPart: row.bodyPart,
        total: 0,
        imageUrl: null,
        muscles: [],
      };
      const imageUrl =
        imageByMuscle.get(`${row.bodyPart}|${row.targetMuscle}`) ?? null;
      entry.total += row.total;
      entry.muscles.push({
        targetMuscle: row.targetMuscle,
        total: row.total,
        imageUrl,
      });
      // La zona hereda la lámina de su músculo más numeroso: es la que mejor
      // representa lo que el usuario encontrará dentro.
      if (!entry.imageUrl && imageUrl) entry.imageUrl = imageUrl;
      byBodyPart.set(row.bodyPart, entry);
    }

    for (const group of byBodyPart.values()) {
      group.muscles.sort((a, b) => b.total - a.total);
      const richest = group.muscles.find((muscle) => muscle.imageUrl);
      if (richest) group.imageUrl = richest.imageUrl;
    }
    return [...byBodyPart.values()].sort((a, b) => b.total - a.total);
  }

  private vocabulary: { words: Vocabulary; loadedAt: number } | null = null;

  /**
   * Lista de ejercicios. Con `search` la búsqueda tolera erratas, acentos y
   * sinónimos y puede proponer una corrección (D8); sin búsqueda ni filtros
   * nuevos sigue el camino de siempre, por nombre.
   */
  async listVisibleForUser(
    userId: string,
    filters: ExerciseFilterInput,
  ): Promise<ExercisePageResponse> {
    const plan = filters.search ? planSearch(filters.search) : null;
    const searching = plan !== null && plan.groups.length > 0;
    const order: ExerciseOrder = filters.order ?? (searching ? 'relevancia' : 'nombre');
    const tolerant =
      searching ||
      order !== 'nombre' ||
      Boolean(filters.equipmentText || filters.muscleText || filters.withImage);

    // «¿Quisiste decir…?» sale del vocabulario en memoria, antes de consultar:
    // si hay una corrección clara se busca directamente la consulta corregida
    // («sentadilla», no todo lo que se parece a «sentadiya»).
    const suggestion =
      searching && plan ? suggestCorrection(plan, await this.searchVocabulary()) : null;
    const search = (searchPlan: SearchPlan | null) =>
      this.exercisesRepository.searchVisibleForUser(userId, filters, searchPlan, order);

    let result: ExercisePageResult;
    if (!tolerant) {
      result = await this.exercisesRepository.listVisibleForUser(userId, { ...filters, search: undefined });
    } else if (suggestion) {
      result = await search(planSearch(suggestion));
      // La corrección no encontró nada: se queda lo que dé la búsqueda tolerante.
      if (result.count === 0) result = await search(plan);
    } else {
      result = await search(searching ? plan : null);
    }

    return {
      items: await this.toListItems(result.rows, userId),
      page: filters.page,
      pageSize: filters.pageSize,
      total: result.count,
      totalPages: Math.ceil(result.count / filters.pageSize),
      sugerencia: suggestion,
      consulta: plan?.normalized ?? null,
    };
  }

  /** Recientes y más usados de la persona, y populares del catálogo, para el buscador vacío. */
  async listShortcuts(userId: string, limit: number): Promise<ExerciseShortcutsResponse> {
    const page = (order: ExerciseOrder) =>
      this.exercisesRepository.searchVisibleForUser(
        userId,
        { page: 1, pageSize: limit } as ExerciseFilterInput,
        null,
        order,
      );
    // En serie a propósito: son tres consultas pequeñas y no merece ocupar tres conexiones.
    const recent = await page('recientes');
    const mostUsed = await page('masUsados');
    const popular = await page('populares');
    return {
      recientes: await this.toListItems(recent.rows, userId),
      masUsados: await this.toListItems(mostUsed.rows, userId),
      populares: await this.toListItems(popular.rows, userId),
    };
  }

  /** Respuesta de lista: comunidad (me gusta, favorito) e imagen fija de cada ejercicio. */
  private async toListItems(rows: readonly ExerciseModel[], userId: string): Promise<ExerciseResponse[]> {
    const items = await this.community.decorate(rows.map(mapExerciseToResponse), userId);
    const stills = await this.exercisesRepository.findStills(items.map((item) => item.id));
    for (const item of items) item.imagenUrl = stills.get(item.id) ?? null;
    return items;
  }

  private async searchVocabulary(): Promise<Vocabulary> {
    const cached = this.vocabulary;
    if (cached && Date.now() - cached.loadedAt < VOCABULARY_TTL_MS) return cached.words;
    try {
      const words = buildVocabulary(await this.exercisesRepository.listSearchNames());
      this.vocabulary = { words, loadedAt: Date.now() };
      return words;
    } catch {
      // Sin vocabulario no hay sugerencia, pero la búsqueda sigue funcionando.
      return cached?.words ?? new Map();
    }
  }

  /** Ficha para quien mira: añade me gusta/favorito y admite ejercicios privados alcanzables por una rutina visible (D3). */
  async getExerciseDetail(exerciseId: string, userId: string): Promise<ExerciseResponse> {
    await this.community.assertReadable(exerciseId, userId);
    const model =
      (await this.exercisesRepository.findVisibleById(exerciseId, userId)) ??
      (await this.exercisesRepository.findByIdAnyOwner(exerciseId));
    if (!model) throw new NotFoundException('Ejercicio no encontrado.');
    const [decorated] = await this.community.decorate([mapExerciseToResponse(model)], userId);
    const videos = (await this.videos.listApprovedFor([model.id])).get(model.id);
    // Solo los ejercicios con vídeo aprobado traen el campo: el contrato no cambia para el resto.
    return videos?.length ? { ...decorated, videos } : decorated;
  }

  async getVisibleExerciseOrFail(
    exerciseId: string,
    userId: string,
  ): Promise<ExerciseResponse> {
    const exercise = await this.findVisibleExerciseModelOrFail(exerciseId, userId);
    return mapExerciseToResponse(exercise);
  }

  async createGlobalExercise(
    actor: AuthenticatedUser,
    input: CreateGlobalExerciseInput,
  ): Promise<ExerciseResponse> {
    const equipmentIds = await this.validateEquipmentIds(
      input.equipmentIds,
      actor.tenantScope,
    );
    let exerciseId: string;
    try {
      exerciseId = await this.sequelize.transaction(async (transaction) => {
        const exercise = await this.exercisesRepository.createGlobal(input, transaction);
        await this.exercisesRepository.replaceExerciseEquipment(
          exercise.id,
          equipmentIds,
          transaction,
        );
        return exercise.id;
      });
    } catch (error) {
      // El catálogo compartido no admite dos ejercicios con el mismo nombre: la
      // unicidad la impone un índice parcial, así que dos altas simultáneas
      // llegan aquí en vez de colarse. Sin esta traducción el alta repetida
      // respondía 500, y cualquier siembra reejecutada duplicaba el catálogo.
      if (error instanceof UniqueConstraintError) {
        throw new ConflictException('Ya existe un ejercicio con ese nombre en el catálogo.');
      }
      throw error;
    }

    const exercise = await this.exercisesRepository.findGlobalById(exerciseId);
    return mapExerciseToResponse(this.requireExercise(exercise));
  }

  /**
   * Crea un ejercicio propio.
   *
   * Si el alta llega con un músculo, la máquina se deduce del catálogo y el
   * grupo muscular se toma de la taxonomía: la persona solo elige qué quiere
   * entrenar. Si llega con el grupo escrito a mano —la forma anterior— se
   * respeta tal cual y no se deduce nada.
   */
  async createPersonalExercise(
    actor: AuthenticatedUser,
    input: CreatePersonalExerciseInput,
  ): Promise<ExerciseResponse> {
    const resolved = await this.resolveMuscleDrivenInput(input);
    const userId = actor.id;
    // Un ejercicio personal solo puede apuntar al equipo del gimnasio del socio.
    const equipmentIds = await this.validateEquipmentIds(
      resolved.equipmentIds,
      actor.tenantId,
    );
    const exerciseId = await this.sequelize.transaction(async (transaction) => {
      const exercise = await this.exercisesRepository.createPersonal(
        userId,
        resolved,
        transaction,
      );
      await this.exercisesRepository.replaceExerciseEquipment(
        exercise.id,
        equipmentIds,
        transaction,
      );
      return exercise.id;
    });

    return this.getVisibleExerciseOrFail(exerciseId, userId);
  }

  async updatePersonalExercise(
    actor: AuthenticatedUser,
    exerciseId: string,
    input: UpdateExerciseInput,
  ): Promise<ExerciseResponse> {
    const userId = actor.id;
    const exercise = await this.findPersonalOwnedExerciseOrFail(userId, exerciseId);
    const equipmentIds =
      input.equipmentIds === undefined
        ? undefined
        : await this.validateEquipmentIds(input.equipmentIds, actor.tenantId);

    await this.sequelize.transaction(async (transaction) => {
      await this.exercisesRepository.updateExercise(exercise, input, transaction);

      if (equipmentIds !== undefined) {
        await this.exercisesRepository.replaceExerciseEquipment(
          exercise.id,
          equipmentIds,
          transaction,
        );
      }
    });

    return this.getVisibleExerciseOrFail(exerciseId, userId);
  }

  async updateGlobalExercise(
    actor: AuthenticatedUser,
    exerciseId: string,
    input: UpdateExerciseInput,
  ): Promise<ExerciseResponse> {
    const exercise = await this.findGlobalExerciseOrFail(exerciseId);
    const equipmentIds =
      input.equipmentIds === undefined
        ? undefined
        : await this.validateEquipmentIds(input.equipmentIds, actor.tenantScope);

    await this.sequelize.transaction(async (transaction) => {
      await this.exercisesRepository.updateExercise(exercise, input, transaction);

      if (equipmentIds !== undefined) {
        await this.exercisesRepository.replaceExerciseEquipment(
          exercise.id,
          equipmentIds,
          transaction,
        );
      }
    });

    const updatedExercise = await this.exercisesRepository.findGlobalById(exerciseId);
    return mapExerciseToResponse(this.requireExercise(updatedExercise));
  }

  async inactivatePersonalExercise(
    userId: string,
    exerciseId: string,
  ): Promise<ExerciseResponse> {
    const exercise = await this.findPersonalOwnedExerciseOrFail(userId, exerciseId);
    // The exercise row stays (routines may still point to it), but what its
    // owner uploaded to it is deleted with it, file included (ADR-0017).
    await this.personalMedia.removeAllOf(exercise, async (transaction) => {
      await this.exercisesRepository.markInactive(exercise, transaction);
    });
    return mapExerciseToResponse(exercise);
  }

  async inactivateGlobalExercise(exerciseId: string): Promise<ExerciseResponse> {
    const exercise = await this.findGlobalExerciseOrFail(exerciseId);
    const inactiveExercise = await this.exercisesRepository.markInactive(exercise);
    return mapExerciseToResponse(inactiveExercise);
  }

  async listFavorites(userId: string): Promise<FavoriteExerciseResponse[]> {
    const favorites = await this.exercisesRepository.listFavorites(userId);
    return favorites.map(mapFavoriteToResponse);
  }

  async addFavorite(
    userId: string,
    exerciseId: string,
  ): Promise<FavoriteMutationResponse> {
    await this.findVisibleExerciseModelOrFail(exerciseId, userId);

    try {
      const favorite = await this.exercisesRepository.createFavorite(userId, exerciseId);
      return {
        id: favorite.id,
        ejercicioId: favorite.exerciseId,
        fechaSeleccion: favorite.selectedAt,
      };
    } catch (error: unknown) {
      if (error instanceof UniqueConstraintError) {
        throw new ConflictException('El ejercicio ya está seleccionado como frecuente.');
      }
      throw error;
    }
  }

  async removeFavorite(userId: string, exerciseId: string): Promise<{ deleted: true }> {
    const deletedRows = await this.exercisesRepository.deleteFavorite(userId, exerciseId);

    if (deletedRows === 0) {
      throw new NotFoundException('Ejercicio frecuente no encontrado.');
    }

    return { deleted: true };
  }

  private async findVisibleExerciseModelOrFail(
    exerciseId: string,
    userId: string,
  ): Promise<ExerciseModel> {
    const exercise = await this.exercisesRepository.findVisibleById(exerciseId, userId);

    if (!exercise) {
      throw new NotFoundException('Ejercicio no encontrado o no visible para el usuario.');
    }

    return exercise;
  }

  private async findPersonalOwnedExerciseOrFail(
    userId: string,
    exerciseId: string,
  ): Promise<ExerciseModel> {
    const exercise = await this.findVisibleExerciseModelOrFail(exerciseId, userId);

    if (exercise.type !== ExerciseType.PERSONAL || exercise.createdByUserId !== userId) {
      throw new ForbiddenException('Solo puedes modificar tus ejercicios personales.');
    }

    return exercise;
  }

  private async findGlobalExerciseOrFail(exerciseId: string): Promise<ExerciseModel> {
    const exercise = await this.exercisesRepository.findGlobalById(exerciseId);

    if (!exercise) {
      throw new NotFoundException('Ejercicio global no encontrado.');
    }

    return exercise;
  }

  /**
   * Convierte el alta guiada por músculo en la forma que espera el modelo.
   *
   * Lo que la persona no declara se toma del catálogo, no de un valor por
   * defecto inventado: el grupo muscular sale de la taxonomía y el equipamiento
   * de lo que de verdad se usa para ese músculo en los ejercicios existentes.
   * Lo que la persona sí declara nunca se pisa.
   */
  private async resolveMuscleDrivenInput(
    input: CreatePersonalExerciseInput,
  ): Promise<ResolvedExerciseInput> {
    const { muscleCode, equipmentLabel, muscleGroup, ...rest } = input;

    if (!muscleCode) {
      if (!muscleGroup) {
        throw new BadRequestException(
          'Indica el músculo entrenado o el grupo muscular.',
        );
      }
      return { ...rest, muscleGroup };
    }

    const inference = await this.equipmentInference.inferForMuscle(muscleCode);
    const chosen =
      (equipmentLabel
        ? [inference.primary, ...inference.alternatives].find(
            (option) => option?.label === equipmentLabel.toLowerCase(),
          )
        : inference.primary) ?? inference.primary;

    return {
      ...rest,
      muscleGroup: muscleGroup ?? inference.muscleGroupName,
      targetMuscle: rest.targetMuscle ?? inference.muscleName,
      bodyPart: rest.bodyPart ?? inference.muscleGroupName,
      // Columna real del catálogo: así el ejercicio propio se filtra y se
      // compara con los globales por el mismo campo, en vez de quedar aparte.
      requiredEquipment: chosen?.label ?? null,
      metadata: {
        ...rest.metadata,
        // Procedencia: permite revisar por qué salió esa máquina y recalcularla
        // si el catálogo cambia, sin tener que adivinarlo desde la etiqueta.
        muscleCode: inference.muscleCode,
        equipmentName: chosen?.name ?? null,
        equipmentType: chosen?.type ?? null,
        equipmentInferredFromCatalogue: equipmentLabel === null,
      },
    };
  }

  /**
   * El alcance llega hasta aqui porque enlazar es una forma de leer: sin el,
   * un ejercicio podia quedar apuntando al equipo de otro gimnasio, y la
   * respuesta de validacion confirmaba de paso que ese identificador existia.
   */
  private async validateEquipmentIds(
    equipmentIds: string[],
    tenantScope: string | null,
  ): Promise<string[]> {
    const uniqueEquipmentIds = [...new Set(equipmentIds)];
    const linkableIds = await this.equipmentRepository.findLinkableIds(
      uniqueEquipmentIds,
      tenantScope,
    );

    if (linkableIds.length !== uniqueEquipmentIds.length) {
      throw new BadRequestException(
        'Uno o más equipos no existen o están inactivos.',
      );
    }

    return uniqueEquipmentIds;
  }

  private requireExercise(exercise: ExerciseModel | null): ExerciseModel {
    if (!exercise) {
      throw new NotFoundException('Ejercicio no encontrado.');
    }

    return exercise;
  }
}
