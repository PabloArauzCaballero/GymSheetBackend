import { HttpStatus } from "@nestjs/common";
import type { Response } from "express";
import { Readable } from "stream";
import { respondWithStoredObject } from "./ranged-object-response";

const bytes = Buffer.from("0123456789");

function fakes() {
  const headers: Record<string, string> = {};
  const response = {
    setHeader: (name: string, value: string) => { headers[name] = value; },
    status: jest.fn(),
  } as unknown as Response;
  const storage = {
    statSize: jest.fn(async () => bytes.length),
    downloadRange: jest.fn(async (_key: string, start: number, end: number) => Readable.from([bytes.subarray(start, end + 1)], { objectMode: false })),
  };
  return { headers, response, storage };
}

describe("respondWithStoredObject", () => {
  it("streams only the requested range as 206 and never downloads the whole object", async () => {
    const { headers, response, storage } = fakes();
    await respondWithStoredObject(storage, "k", "video/mp4", "bytes=2-4", response);
    expect(response.status).toHaveBeenCalledWith(HttpStatus.PARTIAL_CONTENT);
    expect(headers["Content-Range"]).toBe("bytes 2-4/10");
    expect(headers["Content-Length"]).toBe("3");
    expect(storage.downloadRange).toHaveBeenCalledWith("k", 2, 4);
  });

  it("answers 416 with the size and opens no stream", async () => {
    const { headers, response, storage } = fakes();
    await respondWithStoredObject(storage, "k", "video/mp4", "bytes=50-", response);
    expect(response.status).toHaveBeenCalledWith(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE);
    expect(headers["Content-Range"]).toBe("bytes */10");
    expect(storage.downloadRange).not.toHaveBeenCalled();
  });

  it("streams the full object with its length when there is no Range", async () => {
    const { headers, response, storage } = fakes();
    await respondWithStoredObject(storage, "k", "image/jpeg", undefined, response);
    expect(headers["Content-Length"]).toBe("10");
    expect(headers["Accept-Ranges"]).toBe("bytes");
    expect(storage.downloadRange).toHaveBeenCalledWith("k", 0, 9);
  });
});
