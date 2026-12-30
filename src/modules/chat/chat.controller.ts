import { BadRequestException, Body, Controller, Delete, Get, Header, Headers, HttpStatus, Param, Patch, Post, Put, Query, Res, StreamableFile, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { UuidParamPipe } from "../../common/pipes/uuid-param.pipe";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { AuthenticatedUser } from "../../common/types/auth-context.types";
import { env } from "../../config/env";
import { MessageMutationsService } from "./message-mutations.service";
import { ChatService, UploadedChatMedia } from "./chat.service";
import {
  DeleteMessageInput,
  deleteMessageSchema,
  EditMessageInput,
  editMessageSchema,
  ForwardMessageInput,
  forwardMessageSchema,
  SetReactionInput,
  setReactionSchema,
  MessageListQuery,
  SendMediaMessageInput,
  SendMessageInput,
  SetDisappearingMessagesInput,
  SetNicknameInput,
  StartConversationInput,
  messageListQuerySchema,
  sendMediaMessageSchema,
  sendMessageSchema,
  setDisappearingMessagesSchema,
  setNicknameSchema,
  startConversationSchema,
} from "./chat.schemas";
import { RequiresVerifiedEmail } from "../../common/decorators/requires-verified-email.decorator";

/**
 * REST además del gateway de sockets: historial (paginado hacia atrás) y
 * envío para cuando el socket todavía no conectó. `message:send` por socket y
 * `POST .../messages` aquí llaman al mismo `ChatService.sendMessage`, así que
 * cualquiera de los dos caminos termina emitiendo por el socket igual.
 */
@Controller("me/conversations")
export class ChatController {
  constructor(
    private readonly service: ChatService,
    private readonly mutations: MessageMutationsService,
  ) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query("limit") limit?: string,
    @Query("cursor") cursor?: string,
  ) {
    // Paginación opt-in: sin `limit` responde el arreglo completo de siempre
    // (apps ya instaladas); con `limit` responde `{ items, nextCursor }`.
    if (limit === undefined) return this.service.listConversations(user.id);
    const size = Number(limit);
    if (!Number.isInteger(size) || size < 1 || size > 100) throw new BadRequestException("limit debe estar entre 1 y 100.");
    return this.service.listConversationsPage(user.id, size, cursor);
  }

  @Get("pending-replies")
  pendingReplies(@CurrentUser() user: AuthenticatedUser) {
    return this.service.pendingReplies(user.id);
  }

  @RequiresVerifiedEmail()
  @Post()
  start(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(startConversationSchema)) input: StartConversationInput,
  ) {
    return this.service
      .getOrStartConversation(user.id, user.tenantId, input.otherUserId)
      .then((conversationId) => ({ conversationId }));
  }

  @Get(":id/messages")
  listMessages(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", UuidParamPipe) conversationId: string,
    @Query(new ZodValidationPipe(messageListQuerySchema)) query: MessageListQuery,
  ) {
    return this.service.listMessages(conversationId, user.id, query.limit, query.before, query.beforeId);
  }

  @RequiresVerifiedEmail()
  @Post(":id/messages")
  sendMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", UuidParamPipe) conversationId: string,
    @Body(new ZodValidationPipe(sendMessageSchema)) input: SendMessageInput,
  ) {
    if (input.type === "sticker") {
      return this.service.sendStickerMessage(conversationId, user.id, input.stickerId, input.clientRequestId, input.replyToId);
    }
    if (input.type === "location") {
      // `superRefine` en el schema ya garantiza que ambos vengan si el tipo es 'location'.
      return this.service.sendLocationMessage(conversationId, user.id, {
        lat: input.locationLat as number,
        lng: input.locationLng as number,
        ...(input.locationLabel ? { label: input.locationLabel } : {}),
      }, input.clientRequestId, input.replyToId);
    }
    return this.service.sendMessage(conversationId, user.id, input.body as string, input.clientRequestId, input.replyToId);
  }

  /** Reenvía a `:id` un mensaje de `fromConversationId` (quien llama participa en ambas). */
  @RequiresVerifiedEmail()
  @Post(":id/messages/forward")
  forwardMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", UuidParamPipe) conversationId: string,
    @Body(new ZodValidationPipe(forwardMessageSchema)) input: ForwardMessageInput,
  ) {
    return this.service.forwardMessage(conversationId, user.id, input.fromConversationId, input.messageId);
  }

  /** Una reacción por persona: otro emoji la reemplaza, `null` la quita. */
  @RequiresVerifiedEmail()
  @Put(":id/messages/:messageId/reaction")
  setReaction(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", UuidParamPipe) conversationId: string,
    @Param("messageId", UuidParamPipe) messageId: string,
    @Body(new ZodValidationPipe(setReactionSchema)) input: SetReactionInput,
  ) {
    return this.mutations.setReaction(conversationId, messageId, user.id, input.emoji);
  }

  @Delete(":id/messages/:messageId")
  deleteMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", UuidParamPipe) conversationId: string,
    @Param("messageId", UuidParamPipe) messageId: string,
    @Query(new ZodValidationPipe(deleteMessageSchema)) input: DeleteMessageInput,
  ) {
    return this.mutations.deleteMessage(conversationId, messageId, user.id, input);
  }

  @RequiresVerifiedEmail()
  @Patch(":id/messages/:messageId")
  editMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", UuidParamPipe) conversationId: string,
    @Param("messageId", UuidParamPipe) messageId: string,
    @Body(new ZodValidationPipe(editMessageSchema)) input: EditMessageInput,
  ) {
    return this.mutations.editMessage(conversationId, messageId, user.id, input);
  }

  @RequiresVerifiedEmail()
  @Post(":id/messages/media")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: env.CHAT_MEDIA_MAX_BYTES, files: 1 } }))
  sendMediaMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", UuidParamPipe) conversationId: string,
    @UploadedFile() file: UploadedChatMedia | undefined,
    @Body(new ZodValidationPipe(sendMediaMessageSchema)) input: SendMediaMessageInput,
  ) {
    if (!file) throw new BadRequestException("Se requiere un archivo.");
    return this.service.sendMediaMessage(conversationId, user.id, file, {
      type: input.type,
      body: input.body,
      viewOnce: input.viewOnce,
      ...(input.replyToId ? { replyToId: input.replyToId } : {}),
      ...(input.clientRequestId ? { clientRequestId: input.clientRequestId } : {}),
    });
  }

  @Post(":id/messages/:messageId/view")
  viewMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", UuidParamPipe) conversationId: string,
    @Param("messageId", UuidParamPipe) messageId: string,
  ) {
    return this.service.viewMessage(conversationId, messageId, user.id);
  }

  @Get(":id/messages/:messageId/media")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async media(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", UuidParamPipe) conversationId: string,
    @Param("messageId", UuidParamPipe) messageId: string,
    @Headers("range") rangeHeader: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const media = await this.service.openMedia(conversationId, messageId, user.id, rangeHeader);
    response.setHeader("Accept-Ranges", "bytes");
    if (media.range === "unsatisfiable") {
      response.status(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE);
      response.setHeader("Content-Range", `bytes */${media.size}`);
      return new StreamableFile(Buffer.alloc(0), { type: media.mimeType });
    }
    if (media.range) {
      response.status(HttpStatus.PARTIAL_CONTENT);
      response.setHeader("Content-Range", `bytes ${media.range.start}-${media.range.end}/${media.size}`);
      response.setHeader("Content-Length", String(media.range.end - media.range.start + 1));
    } else {
      response.setHeader("Content-Length", String(media.size));
    }
    return new StreamableFile(media.stream, { type: media.mimeType, disposition: "inline" });
  }

  @Patch(":id/nickname")
  setNickname(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", UuidParamPipe) conversationId: string,
    @Body(new ZodValidationPipe(setNicknameSchema)) input: SetNicknameInput,
  ) {
    return this.service.setNickname(conversationId, user.id, input.nickname);
  }

  /** Mensajes temporales de la conversación; cualquiera de los participantes que pueda escribir lo cambia. */
  @Put(":id/disappearing")
  setDisappearing(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", UuidParamPipe) conversationId: string,
    @Body(new ZodValidationPipe(setDisappearingMessagesSchema)) input: SetDisappearingMessagesInput,
  ) {
    return this.service.setDisappearingMessages(conversationId, user.id, input.seconds);
  }

  @Post(":id/read")
  markRead(@CurrentUser() user: AuthenticatedUser, @Param("id", UuidParamPipe) conversationId: string) {
    return this.service.markRead(conversationId, user.id);
  }
}
