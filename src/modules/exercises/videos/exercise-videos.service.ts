import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/sequelize";
import { literal, Op, UniqueConstraintError, WhereOptions } from "sequelize";
import { ExerciseStatus, ExerciseType } from "../../../common/enums/domain.enums";
import { AuthenticatedUser } from "../../../common/types/auth-context.types";
import { ExerciseModel } from "../exercise.model";
import { ExerciseVideoRefModel, ExerciseVideoStatus } from "./exercise-video-ref.model";
import {
  ApproveExerciseVideoInput,
  ListExerciseVideosQuery,
  ProposeExerciseVideoInput,
  RejectExerciseVideoInput,
} from "./exercise-videos.schemas";
import { YoutubeOembedClient } from "./youtube-oembed.client";

/** Tope de propuestas sin revisar por persona: la cola es de una sola persona. */
export const MAX_PENDING_PROPOSALS_PER_USER = 20;

/** Lo que ven las apps: nada de quién lo propuso ni de cómo se revisó. */
export type ExerciseVideoResponse = {
  id: string;
  videoId: string;
  language: "es" | "en";
  title: string | null;
  channelName: string;
  channelUrl: string;
  startSeconds: number | null;
  endSeconds: number | null;
};

export type ExerciseVideoAdminResponse = ExerciseVideoResponse & {
  exerciseId: string;
  exerciseName: string | null;
  status: ExerciseVideoStatus;
  priority: number;
  proposedBy: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  verifiedAt: string | null;
  rejectedReason: string | null;
  madeForKids: boolean | null;
  createdAt: string;
};

export type ExerciseVideoQueuePage = { items: ExerciseVideoAdminResponse[]; nextCursor: string | null };

export function toVideoResponse(row: ExerciseVideoRefModel): ExerciseVideoResponse {
  return {
    id: row.id,
    videoId: row.videoId,
    language: row.language,
    title: row.title,
    channelName: row.channelName,
    channelUrl: row.channelUrl,
    startSeconds: row.startSeconds,
    endSeconds: row.endSeconds,
  };
}

function toAdminResponse(row: ExerciseVideoRefModel): ExerciseVideoAdminResponse {
  return {
    ...toVideoResponse(row),
    exerciseId: row.exerciseId,
    exerciseName: row.exercise ? (row.exercise.nameEs ?? row.exercise.name) : null,
    status: row.status,
    priority: row.priority,
    proposedBy: row.proposedBy,
    approvedBy: row.approvedBy,
    approvedAt: row.approvedAt?.toISOString() ?? null,
    verifiedAt: row.verifiedAt?.toISOString() ?? null,
    rejectedReason: row.rejectedReason,
    madeForKids: row.madeForKids,
    createdAt: row.createdAt.toISOString(),
  };
}

function encodeCursor(row: ExerciseVideoRefModel): string {
  return Buffer.from(`${row.createdAt.toISOString()}|${row.id}`).toString("base64url");
}

function decodeCursor(cursor: string): { createdAt: Date; id: string } {
  const [iso, id] = Buffer.from(cursor, "base64url").toString("utf8").split("|");
  const createdAt = new Date(iso ?? "");
  if (!id || Number.isNaN(createdAt.getTime())) throw new BadRequestException("Cursor inválido.");
  return { createdAt, id };
}

@Injectable()
export class ExerciseVideosService {
  private readonly logger = new Logger(ExerciseVideosService.name);

  constructor(
    @InjectModel(ExerciseVideoRefModel) private readonly refs: typeof ExerciseVideoRefModel,
    @InjectModel(ExerciseModel) private readonly exercises: typeof ExerciseModel,
    private readonly oembed: YoutubeOembedClient,
  ) {}

  /** Cualquier cuenta propone; solo se aprueba desde la consola de administración. */
  async propose(
    actor: AuthenticatedUser,
    exerciseId: string,
    input: ProposeExerciseVideoInput,
  ): Promise<ExerciseVideoResponse & { status: ExerciseVideoStatus }> {
    const exercise = await this.requireGlobalExercise(exerciseId);
    const pending = await this.refs.count({ where: { proposedBy: actor.id, status: "PROPOSED" } });
    if (pending >= MAX_PENDING_PROPOSALS_PER_USER) {
      throw new HttpException(
        "Tienes demasiadas propuestas pendientes. Espera a que se revisen.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const credit = await this.verifyOrFail(input.video);
    const row = await this.createRow(exercise.id, input, credit, actor.id);
    this.logger.log({ event: "exercise_videos.proposed", exerciseId: exercise.id, refId: row.id });
    return { ...toVideoResponse(row), status: row.status };
  }

  async listQueue(query: ListExerciseVideosQuery): Promise<ExerciseVideoQueuePage> {
    const where: WhereOptions[] = [{ status: query.status }];
    if (query.cursor) {
      const { createdAt, id } = decodeCursor(query.cursor);
      where.push({
        [Op.or]: [{ createdAt: { [Op.gt]: createdAt } }, { createdAt, id: { [Op.gt]: id } }],
      });
    }
    const rows = await this.refs.findAll({
      where: { [Op.and]: where },
      include: [{ model: ExerciseModel, attributes: ["id", "name", "nameEs"], required: false }],
      order: [
        ["createdAt", "ASC"],
        ["id", "ASC"],
      ],
      limit: query.limit + 1,
    });
    const page = rows.slice(0, query.limit);
    return {
      items: page.map(toAdminResponse),
      nextCursor: rows.length > query.limit ? encodeCursor(page[page.length - 1]) : null,
    };
  }

  async approve(
    actor: AuthenticatedUser,
    refId: string,
    input: ApproveExerciseVideoInput,
  ): Promise<ExerciseVideoAdminResponse> {
    const row = await this.requireRef(refId);
    if (row.status === "APPROVED") return toAdminResponse(row);
    // Se vuelve a verificar al aprobar: entre la propuesta y la revisión el
    // vídeo pudo desaparecer, y el crédito debe ser el actual.
    const result = await this.oembed.verify(row.videoId);
    if (result.outcome === "UNAVAILABLE") throw new ServiceUnavailableException("YouTube no responde. Reintenta en un momento.");
    if (result.outcome === "UNPLAYABLE") {
      await row.update({ status: "BROKEN", verifiedAt: new Date() });
      throw new ConflictException("El vídeo ya no se puede reproducir incrustado.");
    }
    await row.update({
      status: "APPROVED",
      approvedBy: actor.id,
      approvedAt: new Date(),
      rejectedReason: null,
      verifiedAt: new Date(),
      title: result.title || row.title,
      channelName: result.channelName,
      channelUrl: result.channelUrl,
      ...(input.priority !== undefined ? { priority: input.priority } : {}),
    });
    return toAdminResponse(row);
  }

  async reject(
    actor: AuthenticatedUser,
    refId: string,
    input: RejectExerciseVideoInput,
  ): Promise<ExerciseVideoAdminResponse> {
    const row = await this.requireRef(refId);
    await row.update({
      status: "REJECTED",
      approvedBy: null,
      approvedAt: null,
      rejectedReason: input.reason ?? null,
    });
    this.logger.log({ event: "exercise_videos.rejected", refId, actorId: actor.id });
    return toAdminResponse(row);
  }

  /** Aprobados por ejercicio, español primero y luego por prioridad. Alimenta el detalle. */
  async listApprovedFor(exerciseIds: readonly string[]): Promise<Map<string, ExerciseVideoResponse[]>> {
    const result = new Map<string, ExerciseVideoResponse[]>();
    if (exerciseIds.length === 0) return result;
    const rows = await this.refs.findAll({
      where: { exerciseId: { [Op.in]: [...exerciseIds] }, status: "APPROVED" },
      order: [
        ["priority", "ASC"],
        ["createdAt", "ASC"],
        ["id", "ASC"],
      ],
    });
    rows.sort((a, b) => Number(b.language === "es") - Number(a.language === "es"));
    for (const row of rows) {
      const list = result.get(row.exerciseId) ?? [];
      list.push(toVideoResponse(row));
      result.set(row.exerciseId, list);
    }
    return result;
  }

  /**
   * Job periódico. Revisa lo aprobado cuya última verificación es más vieja que
   * `recheckAfterMs` y marca `BROKEN` solo lo que YouTube declara irreproducible;
   * un fallo de red no rompe nada.
   */
  async verifyApprovedBatch(
    batchSize: number,
    recheckAfterMs: number,
  ): Promise<{ examined: number; broken: number; skipped: number }> {
    const cutoff = new Date(Date.now() - recheckAfterMs);
    const rows = await this.refs.findAll({
      where: {
        status: "APPROVED",
        [Op.or]: [{ verifiedAt: null }, { verifiedAt: { [Op.lt]: cutoff } }],
      },
      order: literal("verified_at ASC NULLS FIRST, id ASC"),
      limit: batchSize,
    });
    let broken = 0;
    let skipped = 0;
    for (const row of rows) {
      const result = await this.oembed.verify(row.videoId);
      if (result.outcome === "UNAVAILABLE") {
        skipped += 1;
      } else if (result.outcome === "UNPLAYABLE") {
        await row.update({ status: "BROKEN", verifiedAt: new Date() });
        broken += 1;
        this.logger.warn({ event: "exercise_videos.marked_broken", refId: row.id, httpStatus: result.httpStatus });
      } else {
        await row.update({ verifiedAt: new Date(), channelName: result.channelName, channelUrl: result.channelUrl });
      }
    }
    return { examined: rows.length, broken, skipped };
  }

  /** Reutilizado por la siembra: verifica y crea una propuesta sin cupo por persona. */
  async createVerifiedProposal(
    exerciseId: string,
    input: Pick<ProposeExerciseVideoInput, "video" | "language" | "startSeconds" | "endSeconds"> & { priority?: number },
    proposedBy: string | null,
  ): Promise<ExerciseVideoRefModel> {
    const credit = await this.verifyOrFail(input.video);
    return this.createRow(exerciseId, input, credit, proposedBy);
  }

  /**
   * Resuelve un ejercicio global por id, nombre o nombre en español. Si la
   * coincidencia no es única devuelve `AMBIGUOUS_EXERCISE` en vez de elegir uno.
   */
  async findGlobalExerciseByName(name: string): Promise<ExerciseModel | typeof AMBIGUOUS_EXERCISE | null> {
    const matches = await this.exercises.findAll({
      where: {
        type: ExerciseType.GLOBAL,
        status: ExerciseStatus.ACTIVE,
        [Op.or]: [{ id: UUID_RE.test(name) ? name : null }, { name }, { nameEs: name }],
      },
      limit: 2,
    });
    if (matches.length > 1) return AMBIGUOUS_EXERCISE;
    return matches[0] ?? null;
  }

  /** Verifica sin escribir (simulación de la siembra). */
  async assertVerifiable(videoId: string): Promise<void> {
    await this.verifyOrFail(videoId);
  }

  private async verifyOrFail(videoId: string) {
    const result = await this.oembed.verify(videoId);
    if (result.outcome === "UNPLAYABLE") {
      throw new UnprocessableEntityException("Ese vídeo no existe o no permite incrustarse.");
    }
    if (result.outcome === "UNAVAILABLE") {
      throw new ServiceUnavailableException("No pudimos verificar el vídeo con YouTube. Reintenta en un momento.");
    }
    return result;
  }

  private async createRow(
    exerciseId: string,
    input: { video: string; language: "es" | "en"; startSeconds?: number; endSeconds?: number; priority?: number },
    credit: { title: string; channelName: string; channelUrl: string },
    proposedBy: string | null,
  ): Promise<ExerciseVideoRefModel> {
    try {
      return await this.refs.create({
        exerciseId,
        videoId: input.video,
        title: credit.title || null,
        channelName: credit.channelName,
        channelUrl: credit.channelUrl,
        language: input.language,
        startSeconds: input.startSeconds ?? null,
        endSeconds: input.endSeconds ?? null,
        priority: input.priority ?? 100,
        status: "PROPOSED",
        proposedBy,
        verifiedAt: new Date(),
      });
    } catch (error: unknown) {
      if (error instanceof UniqueConstraintError) {
        throw new ConflictException("Ese vídeo ya fue propuesto para este ejercicio.");
      }
      throw error;
    }
  }

  private async requireGlobalExercise(exerciseId: string): Promise<ExerciseModel> {
    const exercise = await this.exercises.findOne({
      where: { id: exerciseId, type: ExerciseType.GLOBAL, status: ExerciseStatus.ACTIVE },
      attributes: ["id"],
    });
    if (!exercise) throw new NotFoundException("Ejercicio no encontrado.");
    return exercise;
  }

  private async requireRef(refId: string): Promise<ExerciseVideoRefModel> {
    const row = await this.refs.findByPk(refId, {
      include: [{ model: ExerciseModel, attributes: ["id", "name", "nameEs"], required: false }],
    });
    if (!row) throw new NotFoundException("Vídeo no encontrado.");
    return row;
  }
}

export const AMBIGUOUS_EXERCISE = "AMBIGUOUS_EXERCISE" as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
