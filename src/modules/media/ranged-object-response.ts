import { HttpStatus, StreamableFile } from "@nestjs/common";
import type { Response } from "express";
import { parseByteRange } from "../chat/chat-media-range";
import type { MediaStorageProvider } from "./media-storage.port";

/**
 * Answers a media GET straight from storage, honoring `Range` (206/416) without
 * ever holding the whole object in memory: size comes from a HEAD and the body
 * is a stream of only the requested bytes. AVPlayer asks videos by ranges and
 * rejects a full 200, so the 206 path is a contract, not an optimization.
 */
export async function respondWithStoredObject(
  storage: Pick<MediaStorageProvider, "statSize" | "downloadRange">,
  key: string,
  mimeType: string,
  rangeHeader: string | undefined,
  response: Response,
): Promise<StreamableFile> {
  const size = await storage.statSize(key);
  response.setHeader("Accept-Ranges", "bytes");
  const range = parseByteRange(rangeHeader, size);
  if (range === "unsatisfiable") {
    response.status(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE);
    response.setHeader("Content-Range", `bytes */${size}`);
    return new StreamableFile(Buffer.alloc(0), { type: mimeType });
  }
  if (range) {
    response.status(HttpStatus.PARTIAL_CONTENT);
    response.setHeader("Content-Range", `bytes ${range.start}-${range.end}/${size}`);
    response.setHeader("Content-Length", String(range.end - range.start + 1));
    return new StreamableFile(await storage.downloadRange(key, range.start, range.end), {
      type: mimeType,
      disposition: "inline",
    });
  }
  response.setHeader("Content-Length", String(size));
  return new StreamableFile(await storage.downloadRange(key, 0, Math.max(size - 1, 0)), {
    type: mimeType,
    disposition: "inline",
  });
}
