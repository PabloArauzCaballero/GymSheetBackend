import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  Inject,
  HttpStatus,
  Param,
  Post,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { UuidParamPipe } from "../../common/pipes/uuid-param.pipe";
import { AuthenticatedUser } from "../../common/types/auth-context.types";
import { env } from "../../config/env";
import { MEDIA_STORAGE_PROVIDER, MediaStorageProvider } from "../media/media-storage.port";
import { respondWithStoredObject } from "../media/ranged-object-response";
import { StoriesService, StoryUploadOptions, UploadedStoryMedia } from "./stories.service";
import { StoryReactionsService } from "./story-reactions.service";
import { RequiresVerifiedEmail } from "../../common/decorators/requires-verified-email.decorator";

/** Stories: foto/video que expira a las 24h, visible solo para el autor y sus matches. */
@Controller("me/stories")
export class StoriesController {
  constructor(
    private readonly service: StoriesService,
    private readonly reactions: StoryReactionsService,
    @Inject(MEDIA_STORAGE_PROVIDER) private readonly mediaStorage: MediaStorageProvider,
  ) {}

  @Get("feed")
  feed(@CurrentUser() user: AuthenticatedUser) {
    return this.service.feed(user.id);
  }

  @RequiresVerifiedEmail()
  @Post()
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: env.CHAT_MEDIA_MAX_BYTES, files: 1 } }))
  upload(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: UploadedStoryMedia | undefined,
    @Body() options: StoryUploadOptions,
  ) {
    return this.service.upload(user.id, user.tenantId, file, options);
  }

  @Get(":id/media")
  // Caché privada y corta: la story es inmutable (la clave es el SHA-256 del
  // contenido), así que el teléfono puede reutilizar lo precargado sin volver a
  // bajarlo. Diez minutos acotan lo que sobrevive en el dispositivo de quien ya
  // tenía acceso si la story se borra o se le retira el permiso.
  @Header("Cache-Control", "private, max-age=600")
  @Header("X-Content-Type-Options", "nosniff")
  async media(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", UuidParamPipe) storyId: string,
    @Headers("range") rangeHeader: string | undefined,
    @Headers("if-none-match") ifNoneMatch: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const media = await this.service.downloadMedia(storyId, user.id);
    response.setHeader("ETag", media.etag);
    if (ifNoneMatch && ifNoneMatch.split(",").some((tag) => tag.trim() === media.etag)) {
      response.status(HttpStatus.NOT_MODIFIED);
      return new StreamableFile(Buffer.alloc(0), { type: media.mimeType });
    }
    // Por rangos (206), como los medios del chat: AVPlayer pide el vídeo a
    // trozos y da por inservible un 200 completo. Se sirve en streaming desde
    // el almacén: nada de cargar el archivo entero en memoria (M05).
    return respondWithStoredObject(this.mediaStorage, media.key, media.mimeType, rangeHeader, response);
  }

  @Get(":id/thumbnail")
  // Same private, short cache as the full media: the thumbnail derives from
  // immutable content, and ten minutes bound what survives a lost permission.
  @Header("Cache-Control", "private, max-age=600")
  @Header("X-Content-Type-Options", "nosniff")
  async thumbnail(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", UuidParamPipe) storyId: string,
    @Headers("if-none-match") ifNoneMatch: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const thumbnail = await this.service.thumbnail(storyId, user.id, ifNoneMatch);
    response.setHeader("ETag", thumbnail.etag);
    if (!thumbnail.buffer) {
      response.status(HttpStatus.NOT_MODIFIED);
      return new StreamableFile(Buffer.alloc(0), { type: thumbnail.mimeType });
    }
    return new StreamableFile(thumbnail.buffer, { type: thumbnail.mimeType, disposition: "inline" });
  }

  @Get(":id/viewers")
  viewers(@CurrentUser() user: AuthenticatedUser, @Param("id", UuidParamPipe) storyId: string) {
    return this.service.viewers(storyId, user.id, user.tenantId);
  }

  @Post(":id/view")
  view(@CurrentUser() user: AuthenticatedUser, @Param("id", UuidParamPipe) storyId: string) {
    return this.service.view(storyId, user.id);
  }

  @RequiresVerifiedEmail()
  @Post(":id/reactions")
  react(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", UuidParamPipe) storyId: string,
    @Body() body: unknown,
  ) {
    return this.reactions.reactToStory(storyId, user.id, user.tenantId, body);
  }

  @RequiresVerifiedEmail()
  @Post(":id/replies")
  reply(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", UuidParamPipe) storyId: string,
    @Body() body: unknown,
  ) {
    return this.reactions.replyToStory(storyId, user.id, user.tenantId, body);
  }

  @Delete(":id")
  remove(@CurrentUser() user: AuthenticatedUser, @Param("id", UuidParamPipe) storyId: string) {
    return this.service.remove(storyId, user.id);
  }
}
