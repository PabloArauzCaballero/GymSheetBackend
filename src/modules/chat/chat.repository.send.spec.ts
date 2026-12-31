import { ChatRepository } from "./chat.repository";

/** `sendMessage` publishes after commit and only if the message is still visible (M01). */
describe("ChatRepository.sendMessage publication", () => {
  const message = { id: "m1", conversationId: "c1", deletedAt: null };

  function build(opts: { revoked?: boolean; hidden?: boolean; rollback?: boolean }) {
    const hooks: Array<() => void> = [];
    const transaction = { LOCK: { UPDATE: "UPDATE" }, afterCommit: (fn: () => void) => hooks.push(fn) };
    const sequelize = {
      transaction: async (work: (t: unknown) => Promise<unknown>) => {
        const result = await work(transaction);
        if (!opts.rollback) hooks.splice(0).forEach((fn) => fn());
        return result;
      },
    };
    const conversations = { findByPk: jest.fn().mockResolvedValue({ revokedAt: opts.revoked ? new Date() : null }) };
    const messages = { findOne: jest.fn().mockResolvedValue(message) };
    const visibility = { findOne: jest.fn().mockResolvedValue(opts.hidden ? {} : null) };
    const repository = new ChatRepository(sequelize as never, conversations as never, {} as never, messages as never, visibility as never);
    jest.spyOn(repository, "createMessage").mockResolvedValue(message as never);
    jest.spyOn(repository, "messageExtras").mockResolvedValue(new Map());
    return repository;
  }
  const flush = () => new Promise((resolve) => setImmediate(resolve));

  it("publishes once the transaction committed", async () => {
    const publish = jest.fn();
    await build({}).sendMessage("c1", "u1", { type: "text" } as never, undefined, publish);
    await flush();
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it("does not publish when the conversation was revoked before the emission", async () => {
    const publish = jest.fn();
    await build({ revoked: true }).sendMessage("c1", "u1", { type: "text" } as never, undefined, publish);
    await flush();
    expect(publish).not.toHaveBeenCalled();
  });

  it("does not publish when the message was hidden before the emission", async () => {
    const publish = jest.fn();
    await build({ hidden: true }).sendMessage("c1", "u1", { type: "text" } as never, undefined, publish);
    await flush();
    expect(publish).not.toHaveBeenCalled();
  });

  it("does not publish on rollback", async () => {
    const publish = jest.fn();
    await build({ rollback: true }).sendMessage("c1", "u1", { type: "text" } as never, undefined, publish);
    await flush();
    expect(publish).not.toHaveBeenCalled();
  });
});
