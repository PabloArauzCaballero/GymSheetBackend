import { BadRequestException } from "@nestjs/common";
import { decodeConversationCursor, encodeConversationCursor } from "./chat.service";

const id = "00000000-0000-4000-8000-00000000000a";

describe("conversation list cursor", () => {
  it("round-trips the sort key keeping the database timestamp text untouched", () => {
    const cursor = { flag: true, at: "2026-12-30 10:11:12.123456+00", id };
    expect(decodeConversationCursor(encodeConversationCursor(cursor))).toEqual(cursor);
  });

  it.each([
    "not-base64-json",
    Buffer.from(JSON.stringify([2, "2026-01-01", id])).toString("base64url"),
    Buffer.from(JSON.stringify([1, "nope", id])).toString("base64url"),
    Buffer.from(JSON.stringify([1, "2026-01-01T00:00:00Z", "'; DROP TABLE x;--"])).toString("base64url"),
  ])("rejects a forged cursor %#", (raw) => {
    expect(() => decodeConversationCursor(raw)).toThrow(BadRequestException);
  });
});
