import {
  ExerciseDataSource,
  ExerciseMediaProvider,
  ExerciseMediaStatus,
  ExerciseMediaType,
  ExerciseStatus,
  ExerciseType,
} from '../../common/enums/domain.enums';
import { EquipmentResponse, mapEquipmentToResponse } from '../equipment/equipment.mapper';
import { ExerciseMediaModel } from './exercise-media.model';
import {
  ExerciseModel,
  LocalizedInstructions,
  LocalizedInstructionSteps,
} from './exercise.model';
import { UserExerciseModel } from './user-exercise.model';

import type { ExerciseVideoResponse } from './videos/exercise-videos.service';

export type ExerciseMediaResponse = {
  id: string;
  exerciseId: string;
  mediaType: ExerciseMediaType;
  provider: ExerciseMediaProvider;
  externalId: string | null;
  url: string;
  thumbnailUrl: string | null;
  mimeType: string | null;
  width: number | null;
  height: number | null;
  checksumSha256: string | null;
  altText: string;
  attribution: string | null;
  license: string | null;
  isPrimary: boolean;
  sortOrder: number;
  status: ExerciseMediaStatus;
  metadata: Record<string, unknown>;
};

export type ExerciseResponse = {
  id: string;
  nombre: string;
  /**
   * Imagen fija para miniaturas y portadas (lámina o póster del vídeo). La
   * rellenan el detalle de una rutina y las listas de ejercicios; en el resto
   * de respuestas no viene.
   */
  imagenUrl?: string | null;
  /** Nombre en español si el original está en inglés; la UI muestra `nombreEs ?? nombre`. */
  nombreEs: string | null;
  grupoMuscular: string;
  descripcion: string | null;
  tipoEjercicio: ExerciseType;
  createdByUsuarioId: string | null;
  estado: ExerciseStatus;
  dataSource: ExerciseDataSource;
  externalId: string | null;
  externalVersion: string | null;
  sourceUrl: string | null;
  sourceLicense: string | null;
  sourceAttribution: string | null;
  category: string | null;
  bodyPart: string | null;
  requiredEquipment: string | null;
  targetMuscle: string | null;
  synergistMuscleGroup: string | null;
  secondaryMuscles: string[];
  instructions: LocalizedInstructions;
  instructionSteps: LocalizedInstructionSteps;
  metadata: Record<string, unknown>;
  equipment: EquipmentResponse[];
  media: ExerciseMediaResponse[];
  /** Comunidad (público): contadores del ejercicio. */
  meGustaTotal: number;
  valoracion: { promedio: number | null; total: number };
  estadoModeracion: string;
  /** Lo que sabe quien mira; las rellena `ExercisesService` en las respuestas de lectura. */
  meGusta?: boolean;
  esFavorito?: boolean;
  /**
   * Vídeos de YouTube aprobados (español primero). Campo opcional y solo en el
   * detalle: las apps instaladas que no lo conocen lo ignoran.
   */
  videos?: ExerciseVideoResponse[];
};

export type ExercisePageResponse = {
  items: ExerciseResponse[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  /** «¿Quisiste decir…?»: la consulta corregida, o `null` si no hace falta. */
  sugerencia: string | null;
  /** Lo que se buscó, normalizado; `null` sin `search`. */
  consulta: string | null;
};

/** Atajos para la pantalla vacía del buscador. */
export type ExerciseShortcutsResponse = {
  recientes: ExerciseResponse[];
  masUsados: ExerciseResponse[];
  populares: ExerciseResponse[];
};

export type FavoriteExerciseResponse = {
  id: string;
  fechaSeleccion: Date;
  ejercicio: ExerciseResponse;
};

export function mapExerciseMediaToResponse(media: ExerciseMediaModel): ExerciseMediaResponse {
  return {
    id: media.id,
    exerciseId: media.exerciseId,
    mediaType: media.mediaType,
    provider: media.provider,
    externalId: media.externalId,
    url: media.url,
    thumbnailUrl: media.thumbnailUrl,
    mimeType: media.mimeType,
    width: media.width,
    height: media.height,
    checksumSha256: media.checksumSha256,
    altText: media.altText,
    attribution: media.attribution,
    license: media.license,
    isPrimary: media.isPrimary,
    sortOrder: media.sortOrder,
    status: media.status,
    metadata: media.metadata,
  };
}

export function mapExerciseToResponse(exercise: ExerciseModel): ExerciseResponse {
  const equipment = (exercise.equipmentLinks ?? [])
    .map((link) => link.equipment)
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .map(mapEquipmentToResponse);

  return {
    id: exercise.id,
    nombre: exercise.name,
    nombreEs: exercise.nameEs ?? null,
    grupoMuscular: exercise.muscleGroup,
    descripcion: exercise.description,
    tipoEjercicio: exercise.type,
    createdByUsuarioId: exercise.createdByUserId,
    estado: exercise.status,
    dataSource: exercise.dataSource,
    externalId: exercise.externalId,
    externalVersion: exercise.externalVersion,
    sourceUrl: exercise.sourceUrl,
    sourceLicense: exercise.sourceLicense,
    sourceAttribution: exercise.sourceAttribution,
    category: exercise.category,
    bodyPart: exercise.bodyPart,
    requiredEquipment: exercise.requiredEquipment,
    targetMuscle: exercise.targetMuscle,
    synergistMuscleGroup: exercise.synergistMuscleGroup,
    secondaryMuscles: exercise.secondaryMuscles,
    instructions: exercise.instructions,
    instructionSteps: exercise.instructionSteps,
    metadata: exercise.metadata,
    equipment,
    media: (exercise.media ?? []).map(mapExerciseMediaToResponse),
    meGustaTotal: exercise.likesCount ?? 0,
    valoracion: {
      promedio: exercise.ratingAverage == null ? null : Number(exercise.ratingAverage),
      total: exercise.ratingCount ?? 0,
    },
    estadoModeracion: exercise.moderationState ?? 'VISIBLE',
  };
}

export function mapFavoriteToResponse(favorite: UserExerciseModel): FavoriteExerciseResponse {
  if (!favorite.exercise) {
    throw new Error('Favorite exercise relation was not loaded.');
  }

  return {
    id: favorite.id,
    fechaSeleccion: favorite.selectedAt,
    ejercicio: mapExerciseToResponse(favorite.exercise),
  };
}
