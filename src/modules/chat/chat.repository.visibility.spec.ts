import { Op } from "sequelize";
import { ChatRepository } from "./chat.repository";

describe("ChatRepository.visibleTo (M06)", () => {
  const repository = new ChatRepository({ escape: (value: string) => `'${value}'` } as never, {} as never, {} as never, {} as never);
  const hiddenPredicate = (where: object) => ((where as Record<symbol, { val: string }>)[Op.and]).val;

  it("hides per-user hidden messages with a correlated NOT EXISTS, not NOT IN", () => {
    const sql = hiddenPredicate(repository.visibleTo("u1"));
    expect(sql).toContain("NOT EXISTS");
    expect(sql).toContain('v.message_id = "MessageModel"."id"');
    expect(sql).toContain("v.user_id = 'u1'");
    expect(sql).not.toContain("NOT IN");
    expect((repository.visibleTo("u1") as Record<symbol, unknown>)[Op.or]).toBeDefined();
  });

  it("can reference the unaliased table for UPDATE statements", () => {
    expect(hiddenPredicate(repository.visibleTo("u1", '"chat"."messages"."id"'))).toContain('v.message_id = "chat"."messages"."id"');
  });
});
