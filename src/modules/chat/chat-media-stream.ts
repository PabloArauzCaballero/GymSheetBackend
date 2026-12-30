import { Readable } from "stream";
import type { MediaStorageProvider } from "../media/media-storage.port";
import { ByteRange, parseByteRange } from "./chat-media-range";
import {
  CHUNK_PLAIN_BYTES,
  CHUNKED_HEADER_BYTES,
  ChatMediaCipher,
  chunkedLayout,
  isChunkedHeader,
  sealedChunkRange,
} from "./chat-media-cipher";

export interface OpenedChatMedia {
  /** Size of the plaintext file, what the client sees in `Content-Range`. */
  readonly size: number;
  readonly range: ByteRange | "unsatisfiable" | null;
  /** Plaintext bytes of the range (or of the whole file). Empty for `unsatisfiable`. */
  readonly stream: Readable;
}

async function readAll(stream: AsyncIterable<Buffer | Uint8Array>): Promise<Buffer> {
  const parts: Buffer[] = [];
  for await (const part of stream) parts.push(Buffer.from(part));
  return Buffer.concat(parts);
}

/**
 * Opens an encrypted chat object and returns only the plaintext bytes the
 * client asked for. `GSCM2` objects fetch just the sealed chunks that cover the
 * range (a few hundred KB for a video seek); legacy `GSCM1` objects have a
 * single tag over everything, so they are read whole, exactly as before.
 */
export async function openChatMedia(
  storage: Pick<MediaStorageProvider, "statSize" | "downloadRange" | "download">,
  cipher: ChatMediaCipher,
  key: string,
  rangeHeader: string | undefined,
): Promise<OpenedChatMedia> {
  const storedSize = await storage.statSize(key);
  const head = await readAll(await storage.downloadRange(key, 0, Math.min(CHUNKED_HEADER_BYTES, storedSize) - 1));
  if (!isChunkedHeader(head)) {
    const plain = cipher.decrypt(await storage.download(key));
    const range = parseByteRange(rangeHeader, plain.length);
    if (range === "unsatisfiable") return { size: plain.length, range, stream: Readable.from([]) };
    const slice = range ? plain.subarray(range.start, range.end + 1) : plain;
    return { size: plain.length, range, stream: Readable.from([slice], { objectMode: false }) };
  }

  const layout = chunkedLayout(storedSize);
  if (!layout) throw new Error("El archivo de chat no contiene un formato cifrado válido.");
  const range = parseByteRange(rangeHeader, layout.plainSize);
  if (range === "unsatisfiable") return { size: layout.plainSize, range, stream: Readable.from([]) };
  const start = range ? range.start : 0;
  const end = range ? range.end : layout.plainSize - 1;
  const first = Math.floor(start / CHUNK_PLAIN_BYTES);
  const last = Math.floor(end / CHUNK_PLAIN_BYTES);
  const sealedBytes = sealedChunkRange(first, last, storedSize);
  const sealed = await storage.downloadRange(key, sealedBytes.start, sealedBytes.end);
  const baseIv = head.subarray(CHUNKED_HEADER_BYTES - 12, CHUNKED_HEADER_BYTES);

  async function* plaintext(): AsyncGenerator<Buffer> {
    let skip = start - first * CHUNK_PLAIN_BYTES;
    let remaining = end - start + 1;
    for await (const chunk of cipher.decryptChunkStream(sealed, baseIv, first, last, layout!)) {
      const piece = chunk.subarray(skip, skip + remaining);
      skip = 0;
      remaining -= piece.length;
      if (piece.length > 0) yield piece;
      if (remaining <= 0) return;
    }
  }
  return { size: layout.plainSize, range, stream: Readable.from(plaintext(), { objectMode: false }) };
}
