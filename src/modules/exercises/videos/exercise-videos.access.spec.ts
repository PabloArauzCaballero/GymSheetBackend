import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_ROUTE_KEY } from '../../../common/decorators/public.decorator';
import { UserRole } from '../../../common/enums/domain.enums';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { AdminExerciseVideosController, ExerciseVideoProposalsController } from './exercise-videos.controller';

/**
 * La puerta de acceso de los vídeos, sin base de datos: la cola exige
 * SYSTEM_ADMIN (RolesGuard exacto) y la propuesta no es pública, así que el
 * JwtAuthGuard global la deja pasar solo con sesión. La prueba con HTTP real
 * está en test/exercise-videos.e2e-spec.ts.
 */
function contextFor(controller: new (...args: never[]) => object, handlerName: string, role: UserRole | null): ExecutionContext {
  const handler = (controller.prototype as Record<string, () => unknown>)[handlerName];
  return {
    getHandler: () => handler,
    getClass: () => controller,
    switchToHttp: () => ({ getRequest: () => ({ user: role ? { role } : undefined }) }),
  } as unknown as ExecutionContext;
}

describe('acceso a los vídeos de ejercicios', () => {
  const guard = new RolesGuard(new Reflector());
  const adminHandlers = ['list', 'approve', 'reject'];

  it.each(adminHandlers)('la cola (%s) deja pasar a SYSTEM_ADMIN', (name) => {
    expect(guard.canActivate(contextFor(AdminExerciseVideosController, name, UserRole.SYSTEM_ADMIN))).toBe(true);
  });

  it.each(adminHandlers)('la cola (%s) rechaza a cualquier otro rol y a quien no tiene usuario', (name) => {
    for (const role of [UserRole.CLIENT, UserRole.MODERATOR, UserRole.BUSINESS, null]) {
      expect(() => guard.canActivate(contextFor(AdminExerciseVideosController, name, role))).toThrow(ForbiddenException);
    }
  });

  it('proponer un vídeo no es una ruta pública: el JwtAuthGuard global exige sesión', () => {
    const reflector = new Reflector();
    const context = contextFor(ExerciseVideoProposalsController, 'propose', UserRole.CLIENT);
    expect(reflector.getAllAndOverride<boolean>(IS_PUBLIC_ROUTE_KEY, [context.getHandler(), context.getClass()])).toBeUndefined();
    // Y cualquier cuenta autenticada puede proponer: nada se publica sin aprobación.
    expect(guard.canActivate(context)).toBe(true);
  });
});
