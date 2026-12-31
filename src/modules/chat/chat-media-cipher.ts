import { Injectable } from "@nestjs/common";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import { env } from "../../config/env";

const MAGIC = Buffer.from("GSCM1", "ascii");
const IV_BYTES = 12;
const TAG_BYTES = 16;

/**
 * Chunked format (`GSCM2`): the plaintext is cut in `CHUNK_PLAIN_BYTES` pieces
 * and each one is sealed with its own GCM tag, so a byte range can be decrypted
 * by fetching only the chunks that cover it (a 25 MB video no longer has to be
 * downloaded and decrypted whole to serve its first 64 KB). Layout:
 * `MAGIC2 | baseIv(12) | chunk0(ct+tag) | chunk1(ct+tag) | ...`.
 * Chunk `i` uses `baseIv` with `i` XOR-ed into its last 4 bytes, and a one-byte
 * AAD flags the last chunk, so reordering or truncating the object fails auth.
 * `GSCM1` objects (one tag for everything) are still read, whole.
 */
const MAGIC_CHUNKED = Buffer.from("GSCM2", "ascii");
export const CHUNK_PLAIN_BYTES = 64 * 1024;
const CHUNK_SEALED_BYTES = CHUNK_PLAIN_BYTES + TAG_BYTES;
export const CHUNKED_HEADER_BYTES = MAGIC_CHUNKED.length + IV_BYTES;

/** Geometry of a `GSCM2` object, derived only from its stored size. */
export interface ChunkedLayout {
  readonly chunkCount: number;
  readonly plainSize: number;
}

export function chunkedLayout(storedSize: number): ChunkedLayout | null {
  const payload = storedSize - CHUNKED_HEADER_BYTES;
  if (payload <= TAG_BYTES) return null;
  const chunkCount = Math.ceil(payload / CHUNK_SEALED_BYTES);
  const plainSize = payload - chunkCount * TAG_BYTES;
  const lastSealed = payload - (chunkCount - 1) * CHUNK_SEALED_BYTES;
  return lastSealed > TAG_BYTES ? { chunkCount, plainSize } : null;
}

/** Stored byte offsets (inclusive) of the sealed chunks `first..last`. */
export function sealedChunkRange(first: number, last: number, storedSize: number): { start: number; end: number } {
  return {
    start: CHUNKED_HEADER_BYTES + first * CHUNK_SEALED_BYTES,
    end: Math.min(CHUNKED_HEADER_BYTES + (last + 1) * CHUNK_SEALED_BYTES, storedSize) - 1,
  };
}

export function isChunkedHeader(head: Buffer): boolean {
  return head.length >= CHUNKED_HEADER_BYTES && head.subarray(0, MAGIC_CHUNKED.length).equals(MAGIC_CHUNKED);
}

function chunkIv(baseIv: Buffer, index: number): Buffer {
  const iv = Buffer.from(baseIv);
  iv.writeUInt32BE((iv.readUInt32BE(IV_BYTES - 4) ^ index) >>> 0, IV_BYTES - 4);
  return iv;
}

/** Encrypts chat objects so a public storage URL exposes ciphertext only. */
@Injectable()
export class ChatMediaCipher {
  private readonly key: Buffer;

  constructor(secret: string = env.CHAT_MEDIA_ENCRYPTION_KEY ?? env.JWT_REFRESH_SECRET) {
    this.key = createHash("sha256")
      .update("gymsheet:chat-media:v1\0", "utf8")
      .update(secret, "utf8")
      .digest();
  }

  encrypt(plainText: Buffer): Buffer {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    const encrypted = Buffer.concat([cipher.update(plainText), cipher.final()]);
    return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), encrypted]);
  }

  /** New uploads: chunked, range-readable (see `GSCM2` above). */
  encryptChunked(plainText: Buffer): Buffer {
    const baseIv = randomBytes(IV_BYTES);
    const chunkCount = Math.max(1, Math.ceil(plainText.length / CHUNK_PLAIN_BYTES));
    const parts: Buffer[] = [MAGIC_CHUNKED, baseIv];
    for (let index = 0; index < chunkCount; index += 1) {
      const cipher = createCipheriv("aes-256-gcm", this.key, chunkIv(baseIv, index));
      cipher.setAAD(Buffer.from([index === chunkCount - 1 ? 1 : 0]));
      const chunk = plainText.subarray(index * CHUNK_PLAIN_BYTES, (index + 1) * CHUNK_PLAIN_BYTES);
      parts.push(cipher.update(chunk), cipher.final(), cipher.getAuthTag());
    }
    return Buffer.concat(parts);
  }

  /**
   * Decrypts the sealed chunks `first..last` of a `GSCM2` object as they
   * arrive from storage, yielding plaintext chunk by chunk. Never holds more
   * than one sealed chunk plus the incoming network fragment.
   */
  async *decryptChunkStream(
    sealed: AsyncIterable<Buffer | Uint8Array>,
    baseIv: Buffer,
    first: number,
    last: number,
    layout: ChunkedLayout,
  ): AsyncGenerator<Buffer> {
    const lastSealedIndex = layout.chunkCount - 1;
    const lastSealedSize = layout.plainSize - lastSealedIndex * CHUNK_PLAIN_BYTES + TAG_BYTES;
    let pending: Buffer = Buffer.alloc(0);
    let index = first;
    const open = (sealedChunk: Buffer, at: number): Buffer => {
      const decipher = createDecipheriv("aes-256-gcm", this.key, chunkIv(baseIv, at));
      decipher.setAAD(Buffer.from([at === lastSealedIndex ? 1 : 0]));
      decipher.setAuthTag(sealedChunk.subarray(sealedChunk.length - TAG_BYTES));
      return Buffer.concat([decipher.update(sealedChunk.subarray(0, sealedChunk.length - TAG_BYTES)), decipher.final()]);
    };
    for await (const fragment of sealed) {
      pending = pending.length === 0 ? Buffer.from(fragment) : Buffer.concat([pending, fragment]);
      while (index <= last) {
        const need = index === lastSealedIndex ? lastSealedSize : CHUNK_SEALED_BYTES;
        if (pending.length < need) break;
        yield open(pending.subarray(0, need), index);
        pending = pending.subarray(need);
        index += 1;
      }
      if (index > last) return;
    }
    if (index <= last) throw new Error("El archivo de chat está incompleto.");
  }

  decrypt(payload: Buffer): Buffer {
    if (isChunkedHeader(payload)) return this.decryptChunkedWhole(payload);
    const headerSize = MAGIC.length + IV_BYTES + TAG_BYTES;
    if (payload.length < headerSize || !payload.subarray(0, MAGIC.length).equals(MAGIC)) {
      throw new Error("El archivo de chat no contiene un formato cifrado válido.");
    }
    const ivStart = MAGIC.length;
    const tagStart = ivStart + IV_BYTES;
    const dataStart = tagStart + TAG_BYTES;
    const decipher = createDecipheriv("aes-256-gcm", this.key, payload.subarray(ivStart, tagStart));
    decipher.setAuthTag(payload.subarray(tagStart, dataStart));
    return Buffer.concat([decipher.update(payload.subarray(dataStart)), decipher.final()]);
  }

  private decryptChunkedWhole(payload: Buffer): Buffer {
    const layout = chunkedLayout(payload.length);
    if (!layout) throw new Error("El archivo de chat no contiene un formato cifrado válido.");
    const baseIv = payload.subarray(MAGIC_CHUNKED.length, CHUNKED_HEADER_BYTES);
    const out: Buffer[] = [];
    for (let index = 0; index < layout.chunkCount; index += 1) {
      const { start, end } = sealedChunkRange(index, index, payload.length);
      const sealedChunk = payload.subarray(start, end + 1);
      const decipher = createDecipheriv("aes-256-gcm", this.key, chunkIv(baseIv, index));
      decipher.setAAD(Buffer.from([index === layout.chunkCount - 1 ? 1 : 0]));
      decipher.setAuthTag(sealedChunk.subarray(sealedChunk.length - TAG_BYTES));
      out.push(decipher.update(sealedChunk.subarray(0, sealedChunk.length - TAG_BYTES)), decipher.final());
    }
    return Buffer.concat(out);
  }
}
