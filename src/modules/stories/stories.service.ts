import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { createHash } from "crypto";
import { extname } from "path";
import { UniqueConstraintError } from "sequelize";
import { env } from "../../config/env";
import { MediaReferenceReleaseService } from "../media/media-reference-release.service";
import { MEDIA_STORAGE_PROVIDER, MediaStorageProvider } from "../media/media-storage.port";
import {
  mapFeedRowsToResponse,
  mapStoryToResponse,
  mapStoryViewersToResponse,
  StoryFeedEntryResponse,
  StoryResponse,
  StoryViewersResponse,
} from "./stories.mapper";
import { StoriesRepository } from "./stories.repository";
import { canViewStory } from "./story-audience.policy";
import { renderStoryThumbnail, STORY_THUMBNAIL_MIME_TYPE } from "./story-thumbnail";
import type { StoryAudienceMode } from "./story-audience.policy";

export interface UploadedStoryMedia {
  readonly originalname: string;
  readonly mimetype: string;
  readonly size: number;
  readonly buffer: Buffer;
}

export interface StoryUploadOptions {
  readonly audienceMode?: unknown;
  readonly recipientIds?: unknown;
  readonly requestId?: unknown;
  readonly caption?: unknown;
}

/** Tope del pie de foto: coincide con `varchar(200)` de la columna. */
export const STORY_CAPTION_MAX_LENGTH = 200;
/** Más de esto deja de ser un pie y tapa la foto. */
const STORY_CAPTION_MAX_LINES = 4;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

@Injectable()
export class StoriesService {
  constructor(
    private readonly repository: StoriesRepository,
    @Inject(MEDIA_STORAGE_PROVIDER) private readonly mediaStorage: MediaStorageProvider,
    private readonly mediaRelease: MediaReferenceReleaseService,
  ) {}

  async upload(
    userId: string,
    tenantId: string,
    file: UploadedStoryMedia | undefined,
    options: StoryUploadOptions = {},
  ): Promise<StoryResponse> {
    if (!file || !file.buffer || file.size === 0) {
      throw new BadRequestException("Se requiere una foto o video no vacío.");
    }
    if (file.size > env.CHAT_MEDIA_MAX_BYTES) {
      throw new BadRequestException(`El archivo excede el tamaño máximo de ${env.CHAT_MEDIA_MAX_BYTES} bytes.`);
    }
    const mimeType = file.mimetype.toLowerCase();
    if (!env.CHAT_MEDIA_ALLOWED_MIME.includes(mimeType)) {
      throw new BadRequestException("Tipo de archivo no admitido.");
    }
    const mediaType = mimeType.startsWith("video/") ? "video" : "image";

    const requestId = this.parseUploadRequestId(options.requestId);
    const contentHash = requestId ? createHash("sha256").update(file.buffer).digest("hex") : null;
    if (requestId && contentHash) {
      const previous = await this.repository.findByUploadRequest(userId, requestId);
      if (previous) {
        if (previous.uploadContentHash !== contentHash) {
          throw new ConflictException("El requestId de subida ya se usó con otro archivo.");
        }
        return mapStoryToResponse(previous);
      }
    }

    const { audienceMode, recipientIds } = this.parseAudienceOptions(options);
    const caption = parseStoryCaption(options.caption);
    if (audienceMode === "SELECTED_CONNECTIONS") {
      const validRecipients = await this.repository.validAudienceRecipients(userId, recipientIds);
      if (validRecipients.length !== recipientIds.length) {
        throw new BadRequestException("La audiencia incluye personas sin una conexión aceptada vigente.");
      }
    }

    const stored = await this.mediaStorage.upload(
      {
        originalName: file.originalname,
        mimeType,
        sizeBytes: file.size,
        buffer: file.buffer,
      },
      { category: "stories", ownerUserId: userId },
    );
    // The ring thumbnail is made once, here, while the bytes are already in
    // memory, instead of on every feed request (M03). A photo that cannot be
    // decoded simply has no thumbnail (null): the client falls back to the avatar.
    const thumbnail = mediaType === "image" ? await this.storeThumbnail(userId, file.buffer) : null;

    try {
      const story = await this.repository.create(
        userId,
        tenantId,
        stored,
        mediaType,
        audienceMode,
        recipientIds,
        requestId && contentHash ? { requestId, contentHash } : undefined,
        caption,
        thumbnail?.key ?? null,
      );
      return mapStoryToResponse(story);
    } catch (error) {
      if (!(error instanceof UniqueConstraintError) || !requestId || !contentHash) throw error;

      // A concurrent upload may have won the unique (owner, requestId) insert.
      // Refcount-aware cleanup preserves the winner's shared asset, while
      // queuing the removal of a distinct losing upload no row references.
      const previous = await this.repository.findByUploadRequest(userId, requestId);
      await this.mediaRelease.clearAndRelease(
        { aggregateType: "story.upload", aggregateId: requestId, provider: stored.provider, storageKeys: thumbnail ? [stored.key, thumbnail.key] : [stored.key] },
        async () => undefined,
      );
      if (!previous) throw error;
      if (previous.uploadContentHash !== contentHash) {
        throw new ConflictException("El requestId de subida ya se usó con otro archivo.");
      }
      return mapStoryToResponse(previous);
    }
  }

  /** Renders and stores the square WebP thumbnail; `null` when the bytes are not a decodable image. */
  private async storeThumbnail(userId: string, image: Buffer): Promise<{ key: string } | null> {
    try {
      const rendered = await renderStoryThumbnail(image);
      const asset = await this.mediaStorage.upload(
        { originalName: "thumbnail.webp", mimeType: STORY_THUMBNAIL_MIME_TYPE, sizeBytes: rendered.byteLength, buffer: rendered },
        { category: "stories", ownerUserId: userId },
      );
      return { key: asset.key };
    } catch {
      return null;
    }
  }

  private parseUploadRequestId(value: unknown): string | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
      throw new BadRequestException("El requestId de subida debe ser un UUID válido.");
    }
    return value;
  }

  async feed(viewerId: string): Promise<StoryFeedEntryResponse[]> {
    const rows = await this.repository.feedForConnections(viewerId);
    return mapFeedRowsToResponse(rows);
  }

  /**
   * Marcar una story como vista exige **la misma regla que el feed**: o es
   * propia, o hay conexión `ACCEPTED`. Antes bastaba con que la story existiera
   * y fuera del mismo gimnasio, y eso abría una incoherencia real: quien no es
   * match no puede *ver* la story en su feed, pero conociendo o adivinando el
   * id sí podía registrarse como espectador y aparecer con nombre y foto en la
   * lista del autor.
   *
   * Quien no cumple recibe 404 y no 403: acceso horizontal no confirma que ese
   * id exista (regla del repo).
   */
  async view(storyId: string, viewerId: string): Promise<{ recorded: true }> {
    await this.requireViewableStory(storyId, viewerId);
    await this.repository.recordView(storyId, viewerId);
    return { recorded: true };
  }

  /**
   * Resolves who may read the media and which object to stream; the controller
   * pipes the bytes (with `Range`) straight from storage, so nothing is buffered here.
   */
  async downloadMedia(
    storyId: string,
    viewerId: string,
  ): Promise<{ key: string; mimeType: string; etag: string }> {
    const story = await this.requireViewableStory(storyId, viewerId);
    return {
      key: story.storageKey,
      mimeType: mimeTypeForStorageKey(story.storageKey),
      etag: storyMediaEtag(story.storageKey),
    };
  }

  /**
   * Miniatura cuadrada de una story de foto para el anillo de la tira, con las
   * mismas reglas de acceso que el medio completo (y sin marcarla como vista).
   * El ETag sale de la clave de almacenamiento, así que una revalidación
   * responde 304 sin descargar ni decodificar la imagen. Un vídeo no tiene
   * miniatura: 404, y el cliente vuelve al avatar.
   */
  async thumbnail(
    storyId: string,
    viewerId: string,
    ifNoneMatch: string | undefined,
  ): Promise<{ etag: string; buffer: Buffer | null; mimeType: string }> {
    const story = await this.requireViewableStory(storyId, viewerId);
    if (!mimeTypeForStorageKey(story.storageKey).startsWith("image/")) {
      throw new NotFoundException("Esta story no tiene miniatura.");
    }
    const etag = storyMediaEtag(`${story.storageKey}#thumbnail`);
    if (ifNoneMatch?.split(",").some((tag) => tag.trim() === etag)) {
      return { etag, buffer: null, mimeType: STORY_THUMBNAIL_MIME_TYPE };
    }
    if (story.thumbnailKey) {
      try {
        return { etag, buffer: await this.mediaStorage.download(story.thumbnailKey), mimeType: STORY_THUMBNAIL_MIME_TYPE };
      } catch {
        // Fall through: the stored thumbnail is missing, regenerate it below.
      }
    }
    // Lazy backfill for stories uploaded before thumbnails were stored: one
    // render, then it is persisted so the next request is a plain read.
    const original = await this.mediaStorage.download(story.storageKey);
    // Upload does not decode images, so a stored "photo" may not be one: that
    // is a story without a thumbnail, not a server error.
    const buffer = await renderStoryThumbnail(original).catch(() => {
      throw new NotFoundException("Esta story no tiene miniatura.");
    });
    await this.persistLazyThumbnail(story, buffer);
    return { etag, buffer, mimeType: STORY_THUMBNAIL_MIME_TYPE };
  }

  private async persistLazyThumbnail(story: { id: string; userId: string }, buffer: Buffer): Promise<void> {
    try {
      const asset = await this.mediaStorage.upload(
        { originalName: "thumbnail.webp", mimeType: STORY_THUMBNAIL_MIME_TYPE, sizeBytes: buffer.byteLength, buffer },
        { category: "stories", ownerUserId: story.userId },
      );
      await this.repository.setThumbnailKey(story.id, asset.key);
    } catch {
      // Best effort: the response does not depend on the backfill succeeding.
    }
  }

  /**
   * Quién vio mi story. Solo el autor: una story ajena responde 404 y no 403,
   * para no confirmar que ese id existe (acceso horizontal, regla del repo).
   */
  async viewers(storyId: string, ownerId: string, tenantId: string): Promise<StoryViewersResponse> {
    const story = await this.repository.findByIdForUser(storyId, ownerId);
    if (!story || story.tenantId !== tenantId) throw new NotFoundException("Story no encontrada.");
    const rows = await this.repository.viewersOf(storyId, tenantId);
    return mapStoryViewersToResponse(storyId, rows);
  }

  async remove(storyId: string, userId: string): Promise<{ deleted: true }> {
    const story = await this.repository.findByIdForUser(storyId, userId);
    // 404, no 403: una story ajena no debe confirmar que existe.
    if (!story) throw new NotFoundException("Story no encontrada.");
    // The file is shared with whoever uploaded the same binary (the key is
    // the SHA-256 of the content): the row always goes, the file only when no
    // other row references it. Under an OPEN report the story is evidence:
    // held (hidden for everyone) instead of deleted, and its row keeps the
    // file referenced. The removal goes through the `media.release` outbox in
    // the transaction that clears the row (ADR-0017 §4).
    await this.mediaRelease.clearAndRelease(
      { aggregateType: "story", aggregateId: story.id, provider: story.storageProvider, storageKeys: story.thumbnailKey ? [story.storageKey, story.thumbnailKey] : [story.storageKey] },
      async (transaction) => {
        if (!(await this.repository.holdIfReported(story.id, transaction))) {
          await this.repository.delete(story, transaction);
        }
      },
    );
    return { deleted: true };
  }

  async requireViewableStory(storyId: string, actorId: string) {
    const story = await this.repository.findById(storyId);
    if (!story) throw new NotFoundException("Story no encontrada.");
    const isOwner = story.userId === actorId;
    const [hasAcceptedConnection, isSelectedRecipient, isBlocked] = isOwner
      ? [true, true, false]
      : await Promise.all([
          this.repository.hasAcceptedConnection(actorId, story.userId),
          story.audienceMode === "SELECTED_CONNECTIONS"
            ? this.repository.isSelectedRecipient(storyId, actorId)
            : Promise.resolve(false),
          this.repository.isBlockedEitherWay(actorId, story.userId),
        ]);
    if (!canViewStory(actorId, {
      authorId: story.userId,
      audienceMode: story.audienceMode ?? "ALL_CONNECTIONS",
      expiresAt: story.expiresAt,
      hiddenAt: story.hiddenAt,
      hasAcceptedConnection,
      isSelectedRecipient,
      isBlocked,
    })) {
      throw new NotFoundException("Story no encontrada.");
    }
    return story;
  }

  private parseAudienceOptions(options: StoryUploadOptions): {
    audienceMode: StoryAudienceMode;
    recipientIds: string[];
  } {
    const rawMode = options.audienceMode;
    const audienceMode = rawMode === undefined || rawMode === "" ? "ALL_CONNECTIONS" : rawMode;
    if (audienceMode !== "ALL_CONNECTIONS" && audienceMode !== "SELECTED_CONNECTIONS") {
      throw new BadRequestException("Modo de audiencia no válido.");
    }
    const rawRecipients = options.recipientIds;
    let recipientIds: unknown = rawRecipients ?? [];
    if (typeof recipientIds === "string") {
      try {
        recipientIds = JSON.parse(recipientIds) as unknown;
      } catch {
        throw new BadRequestException("La lista de audiencia debe ser JSON válido.");
      }
    }
    if (!Array.isArray(recipientIds) || recipientIds.some((id) => typeof id !== "string" || !UUID_PATTERN.test(id))) {
      throw new BadRequestException("La lista de audiencia debe contener UUID válidos.");
    }
    const ids = recipientIds as string[];
    if (new Set(ids).size !== ids.length || ids.length > 100) {
      throw new BadRequestException("La lista de audiencia contiene duplicados o excede el máximo de 100 personas.");
    }
    if (audienceMode === "ALL_CONNECTIONS" && ids.length > 0) {
      throw new BadRequestException("No se puede enviar una lista explícita con ALL_CONNECTIONS.");
    }
    return { audienceMode, recipientIds: ids };
  }
}

/**
 * Normaliza el pie de foto que llega en el multipart.
 *
 * Ausente o en blanco es «sin texto» (NULL), no un error: el campo es opcional
 * y los clientes viejos no lo mandan. Se quitan los caracteres de control salvo
 * el salto de línea, se recortan los extremos y se limitan longitud y líneas.
 */
export function parseStoryCaption(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new BadRequestException("El texto de la story no es válido.");
  // eslint-disable-next-line no-control-regex
  const cleaned = value.replace(/\r\n?/gu, "\n").replace(/[\u0000-\u0009\u000B-\u001F\u007F]/gu, "").trim();
  if (cleaned === "") return null;
  if ([...cleaned].length > STORY_CAPTION_MAX_LENGTH) {
    throw new BadRequestException(`El texto de la story admite hasta ${STORY_CAPTION_MAX_LENGTH} caracteres.`);
  }
  if (cleaned.split("\n").length > STORY_CAPTION_MAX_LINES) {
    throw new BadRequestException(`El texto de la story admite hasta ${STORY_CAPTION_MAX_LINES} líneas.`);
  }
  return cleaned;
}

/**
 * ETag fuerte de un medio de story. La clave de almacenamiento ya deriva del
 * SHA-256 del contenido, así que su huella cambia si y solo si cambian los bytes.
 */
export function storyMediaEtag(storageKey: string): string {
  return `"${createHash("sha256").update(storageKey).digest("hex").slice(0, 32)}"`;
}

function mimeTypeForStorageKey(storageKey: string): string {
  const mimeTypes: Record<string, string> = {
    ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif",
    ".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime",
  };
  return mimeTypes[extname(storageKey).toLowerCase()] ?? "application/octet-stream";
}
