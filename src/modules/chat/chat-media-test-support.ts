import { Readable } from "stream";
import type { ChatService } from "./chat.service";

/** Test double of the ranged-read half of the storage port, backed by an in-memory payload. */
export function rangedStorage(payloadOf: () => Buffer) {
  return {
    statSize: async () => payloadOf().length,
    downloadRange: async (_key: string, start: number, end: number) =>
      Readable.from([payloadOf().subarray(start, end + 1)], { objectMode: false }),
  };
}

/** Opens a chat attachment and collects the plaintext, the way the old buffered `downloadMedia` returned it. */
export async function readMedia(service: ChatService, conversationId: string, messageId: string, userId: string) {
  const opened = await service.openMedia(conversationId, messageId, userId, undefined);
  const parts: Buffer[] = [];
  for await (const part of opened.stream) parts.push(Buffer.from(part as Buffer));
  return { buffer: Buffer.concat(parts), mimeType: opened.mimeType };
}
