import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { Audited } from "../../../common/decorators/audited.decorator";
import { CurrentUser } from "../../../common/decorators/current-user.decorator";
import { Roles } from "../../../common/decorators/roles.decorator";
import { UserRole } from "../../../common/enums/domain.enums";
import { UuidParamPipe } from "../../../common/pipes/uuid-param.pipe";
import { ZodValidationPipe } from "../../../common/pipes/zod-validation.pipe";
import { AuthenticatedUser } from "../../../common/types/auth-context.types";
import { ExerciseVideosService } from "./exercise-videos.service";
import {
  ApproveExerciseVideoInput,
  ListExerciseVideosQuery,
  ProposeExerciseVideoInput,
  RejectExerciseVideoInput,
  approveExerciseVideoSchema,
  listExerciseVideosQuerySchema,
  proposeExerciseVideoSchema,
  rejectExerciseVideoSchema,
} from "./exercise-videos.schemas";

/** Propuestas: cualquier cuenta autenticada; nada se publica sin aprobación. */
@Controller("exercises/:exerciseId/video-proposals")
export class ExerciseVideoProposalsController {
  constructor(private readonly videos: ExerciseVideosService) {}

  @Post()
  propose(
    @CurrentUser() actor: AuthenticatedUser,
    @Param("exerciseId", UuidParamPipe) exerciseId: string,
    @Body(new ZodValidationPipe(proposeExerciseVideoSchema)) input: ProposeExerciseVideoInput,
  ) {
    return this.videos.propose(actor, exerciseId, input);
  }
}

/**
 * Cola de revisión. `SYSTEM_ADMIN` es hoy quien posee `catalog:write` (no hay
 * tabla de permisos desde la franja 7d); esta es la misma puerta que el resto
 * de `admin/exercises`.
 */
@Roles(UserRole.SYSTEM_ADMIN)
@Controller("admin/exercise-videos")
export class AdminExerciseVideosController {
  constructor(private readonly videos: ExerciseVideosService) {}

  @Get()
  list(@Query(new ZodValidationPipe(listExerciseVideosQuerySchema)) query: ListExerciseVideosQuery) {
    return this.videos.listQueue(query);
  }

  @Post(":id/approve")
  @Audited({ domain: "catalog", action: "exercise-video-approve", targetKind: "exercise_video", targetParam: "id" })
  approve(
    @CurrentUser() actor: AuthenticatedUser,
    @Param("id", UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(approveExerciseVideoSchema)) input: ApproveExerciseVideoInput,
  ) {
    return this.videos.approve(actor, id, input);
  }

  @Post(":id/reject")
  @Audited({ domain: "catalog", action: "exercise-video-reject", targetKind: "exercise_video", targetParam: "id" })
  reject(
    @CurrentUser() actor: AuthenticatedUser,
    @Param("id", UuidParamPipe) id: string,
    @Body(new ZodValidationPipe(rejectExerciseVideoSchema)) input: RejectExerciseVideoInput,
  ) {
    return this.videos.reject(actor, id, input);
  }
}
