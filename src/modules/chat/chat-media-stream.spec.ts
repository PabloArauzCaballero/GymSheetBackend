import { randomBytes } from "crypto";
import { Readable } from "stream";
import { CHUNK_PLAIN_BYTES, ChatMediaCipher, chunkedLayout } from "./chat-media-cipher";
import { openChatMedia } from "./chat-media-stream";

const cipher = new ChatMediaCipher("chat-media-stream-test-secret-long-enough");

/** Storage double that records how many bytes were actually read, to prove range reads stay small. */
function storageOf(object: Buffer) {
  const stats = { bytesRead: 0, wholeDownloads: 0 };
  return {
    stats,
    statSize: async () => object.length,
    download: async () => {
      stats.wholeDownloads += 1;
      return object;
    },
    downloadRange: async (_key: string, start: number, end: number) => {
      const slice = object.subarray(start, end + 1);
      stats.bytesRead += slice.length;
      return Readable.from([slice], { objectMode: false });
    },
  };
}

async function collect(stream: Readable): Promise<Buffer> {
  const parts: Buffer[] = [];
  for await (const part of stream) parts.push(Buffer.from(part as Buffer));
  return Buffer.concat(parts);
}

describe("chunked chat media (GSCM2)", () => {
  const plain = randomBytes(CHUNK_PLAIN_BYTES * 5 + 1234);

  it("round-trips the whole object and reports the plaintext size from the stored size", async () => {
    const stored = cipher.encryptChunked(plain);
    expect(chunkedLayout(stored.length)?.plainSize).toBe(plain.length);
    expect(cipher.decrypt(stored).equals(plain)).toBe(true);
    const opened = await openChatMedia(storageOf(stored), cipher, "k", undefined);
    expect(opened.size).toBe(plain.length);
    expect((await collect(opened.stream)).equals(plain)).toBe(true);
  });

  it("serves a range across chunk boundaries reading only the covering chunks", async () => {
    const stored = cipher.encryptChunked(plain);
    const storage = storageOf(stored);
    const start = CHUNK_PLAIN_BYTES * 2 - 10;
    const end = CHUNK_PLAIN_BYTES * 2 + 20;
    const opened = await openChatMedia(storage, cipher, "k", `bytes=${start}-${end}`);
    expect(opened.range).toEqual({ start, end });
    expect((await collect(opened.stream)).equals(plain.subarray(start, end + 1))).toBe(true);
    expect(storage.stats.wholeDownloads).toBe(0);
    expect(storage.stats.bytesRead).toBeLessThan(stored.length / 2);
  });

  it("serves an open-ended and a suffix range, including the short last chunk", async () => {
    const stored = cipher.encryptChunked(plain);
    const tail = await openChatMedia(storageOf(stored), cipher, "k", `bytes=${plain.length - 100}-`);
    expect((await collect(tail.stream)).equals(plain.subarray(plain.length - 100))).toBe(true);
    const suffix = await openChatMedia(storageOf(stored), cipher, "k", "bytes=-50");
    expect((await collect(suffix.stream)).equals(plain.subarray(plain.length - 50))).toBe(true);
  });

  it("answers an out-of-bounds range as unsatisfiable without reading chunks", async () => {
    const stored = cipher.encryptChunked(plain);
    const storage = storageOf(stored);
    const opened = await openChatMedia(storage, cipher, "k", `bytes=${plain.length + 5}-`);
    expect(opened.range).toBe("unsatisfiable");
    expect(storage.stats.bytesRead).toBeLessThan(32);
  });

  it("fails authentication when a chunk is tampered with or the object is truncated", async () => {
    const stored = cipher.encryptChunked(plain);
    const tampered = Buffer.from(stored);
    tampered[100] ^= 0xff;
    await expect(collect((await openChatMedia(storageOf(tampered), cipher, "k", undefined)).stream)).rejects.toThrow();
    const truncated = stored.subarray(0, stored.length - (CHUNK_PLAIN_BYTES + 16));
    await expect(collect((await openChatMedia(storageOf(truncated), cipher, "k", undefined)).stream)).rejects.toThrow();
  });

  it("encrypts a tiny file as a single chunk", async () => {
    const tiny = Buffer.from("x");
    const opened = await openChatMedia(storageOf(cipher.encryptChunked(tiny)), cipher, "k", undefined);
    expect((await collect(opened.stream)).equals(tiny)).toBe(true);
  });

  it("still reads legacy GSCM1 objects, whole, with the same range semantics", async () => {
    const legacy = cipher.encrypt(plain);
    const opened = await openChatMedia(storageOf(legacy), cipher, "k", "bytes=10-19");
    expect(opened.size).toBe(plain.length);
    expect((await collect(opened.stream)).equals(plain.subarray(10, 20))).toBe(true);
  });
});
