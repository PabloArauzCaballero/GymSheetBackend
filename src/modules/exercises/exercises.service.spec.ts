import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { UniqueConstraintError } from 'sequelize';
import { UserRole } from '../../common/enums/domain.enums';
import { AuthenticatedUser } from '../../common/types/auth-context.types';
import { Sequelize } from 'sequelize-typescript';
import { ExerciseType } from '../../common/enums/domain.enums';
import { EquipmentRepository } from '../equipment/equipment.repository';
import { ExerciseModel } from './exercise.model';
import { ExercisesRepository } from './exercises.repository';
import { EquipmentInferenceService } from './equipment-inference.service';
import { ExerciseCommunityService } from './exercise-community.service';
import { ExercisesService } from './exercises.service';
import { PersonalExerciseMediaRelease } from './personal-exercise-media-release';

/** Principal mínimo para las rutas personales; el gimnasio acota el equipo. */
function actorFor(id: string): AuthenticatedUser {
  return {
    id,
    email: 'socio@example.test',
    role: UserRole.CLIENT,
    tenantId: 'topfitness',
    tenantScope: 'topfitness',
    impersonating: false,
  };
}

const ownerId = '00000000-0000-4000-8000-000000000001';
const otherUserId = '00000000-0000-4000-8000-000000000002';
const exerciseId = '00000000-0000-4000-8000-000000000003';

const personalMedia = {
  removeAllOf: jest.fn(
    async (_exercise: unknown, alsoInTransaction: (transaction: unknown) => Promise<void>) =>
      alsoInTransaction({ id: 'tx' }),
  ),
};

function createService(
  repositoryOverrides: Partial<ExercisesRepository>,
  sequelizeOverrides: Partial<Sequelize> = {},
  equipmentOverrides: Partial<EquipmentRepository> = {},
): ExercisesService {
  const exercisesRepository = repositoryOverrides as ExercisesRepository;
  const equipmentRepository = equipmentOverrides as EquipmentRepository;
  // Las pruebas de propiedad no crean ejercicios, así que la deducción de
  // equipamiento nunca llega a invocarse; basta con satisfacer al constructor.
  const equipmentInference = {} as EquipmentInferenceService;
  const sequelize = sequelizeOverrides as Sequelize;

  return new ExercisesService(
    exercisesRepository,
    equipmentRepository,
    equipmentInference,
    sequelize,
    {} as ExerciseCommunityService,
    personalMedia as unknown as PersonalExerciseMediaRelease,
    {} as ExerciseVideosService,
  );
}

import { ExerciseVideosService } from './videos/exercise-videos.service';

describe('ExercisesService ownership', () => {
  it('hides exercises that are not visible to the requesting user', async () => {
    const service = createService({
      findVisibleById: jest.fn().mockResolvedValue(null),
    });

    await expect(service.getVisibleExerciseOrFail(exerciseId, ownerId)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('prevents a user from modifying another user personal exercise', async () => {
    const exercise = {
      id: exerciseId,
      type: ExerciseType.PERSONAL,
      createdByUserId: otherUserId,
    } as ExerciseModel;
    const service = createService({
      findVisibleById: jest.fn().mockResolvedValue(exercise),
    });

    await expect(
      service.updatePersonalExercise(actorFor(ownerId), exerciseId, { name: 'Updated name' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('prevents personal endpoints from modifying global exercises', async () => {
    const exercise = {
      id: exerciseId,
      type: ExerciseType.GLOBAL,
      createdByUserId: null,
    } as ExerciseModel;
    const service = createService({
      findVisibleById: jest.fn().mockResolvedValue(exercise),
    });

    await expect(service.inactivatePersonalExercise(ownerId, exerciseId)).rejects.toThrow(
      ForbiddenException,
    );
  });
});

describe('ExercisesService global catalogue', () => {
  it('reports a repeated catalogue name as a conflict, not a server error', async () => {
    // La unicidad la impone un índice parcial en la base de datos, así que el
    // choque llega como excepción de Sequelize y no como una comprobación
    // previa. Sin traducirlo, dar de alta dos veces el mismo ejercicio
    // respondía 500 y las siembras reejecutadas duplicaban el catálogo en
    // silencio.
    const service = createService(
      { createGlobal: jest.fn() },
      {
        transaction: jest
          .fn()
          .mockRejectedValue(
            new UniqueConstraintError({ errors: [], fields: { nombre: 'Press de banca' } }),
          ),
      },
      { findLinkableIds: jest.fn().mockResolvedValue([]) },
    );

    await expect(
      service.createGlobalExercise(actorFor(ownerId), {
        name: 'Press de banca',
        equipmentIds: [],
      } as never),
    ).rejects.toThrow(ConflictException);
  });
});
