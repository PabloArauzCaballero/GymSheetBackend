import { ConflictException, NotFoundException, ServiceUnavailableException, UnprocessableEntityException } from "@nestjs/common";
import { UniqueConstraintError } from "sequelize";
import { AuthenticatedUser } from "../../../common/types/auth-context.types";
import { ExerciseModel } from "../exercise.model";
import { ExerciseVideoRefModel } from "./exercise-video-ref.model";
import { ExerciseVideosService } from "./exercise-videos.service";
import { OembedVerification, YoutubeOembedClient } from "./youtube-oembed.client";

const actor = { id: "u1" } as AuthenticatedUser;
const OK: OembedVerification = { outcome: "OK", title: "T", channelName: "Canal", channelUrl: "https://www.youtube.com/@c" };

function row(over: Record<string, unknown> = {}) {
  const r: Record<string, unknown> = {
    id: "r1",
    exerciseId: "e1",
    videoId: "dQw4w9WgXcQ",
    language: "es",
    title: "T",
    channelName: "Canal",
    channelUrl: "https://www.youtube.com/@c",
    startSeconds: null,
    endSeconds: null,
    status: "PROPOSED",
    priority: 100,
    proposedBy: "u1",
    approvedBy: null,
    approvedAt: null,
    verifiedAt: null,
    rejectedReason: null,
    madeForKids: null,
    createdAt: new Date("2026-12-30T00:00:00Z"),
    exercise: null,
    ...over,
  };
  r.update = jest.fn(async (patch: Record<string, unknown>) => Object.assign(r, patch));
  return r as unknown as ExerciseVideoRefModel & { update: jest.Mock };
}

function build(verify: OembedVerification, refs: Record<string, jest.Mock> = {}, exercises: Record<string, jest.Mock> = {}) {
  const oembed = { verify: jest.fn().mockResolvedValue(verify) };
  const service = new ExerciseVideosService(
    refs as unknown as typeof ExerciseVideoRefModel,
    exercises as unknown as typeof ExerciseModel,
    oembed as unknown as YoutubeOembedClient,
  );
  return { service, oembed };
}

describe("ExerciseVideosService", () => {
  it("propone en PROPOSED con el crédito verificado y sin exponer quién propuso", async () => {
    const refs = { count: jest.fn().mockResolvedValue(0), create: jest.fn(async (v) => row({ ...v })) };
    const { service } = build(OK, refs, { findOne: jest.fn().mockResolvedValue({ id: "e1" }) });
    const result = await service.propose(actor, "e1", { video: "dQw4w9WgXcQ", language: "es" });
    expect(refs.create).toHaveBeenCalledWith(expect.objectContaining({ status: "PROPOSED", channelName: "Canal", proposedBy: "u1" }));
    expect(result).not.toHaveProperty("proposedBy");
    expect(result.status).toBe("PROPOSED");
  });

  it("no propone sobre un ejercicio inexistente ni con demasiadas pendientes", async () => {
    const missing = build(OK, {}, { findOne: jest.fn().mockResolvedValue(null) });
    await expect(missing.service.propose(actor, "e1", { video: "dQw4w9WgXcQ", language: "es" })).rejects.toThrow(NotFoundException);
    const busy = build(OK, { count: jest.fn().mockResolvedValue(20) }, { findOne: jest.fn().mockResolvedValue({ id: "e1" }) });
    await expect(busy.service.propose(actor, "e1", { video: "dQw4w9WgXcQ", language: "es" })).rejects.toMatchObject({ status: 429 });
  });

  it("distingue vídeo irreproducible (422) de YouTube caído (503) y duplicado (409)", async () => {
    const base = { count: jest.fn().mockResolvedValue(0) };
    const ex = { findOne: jest.fn().mockResolvedValue({ id: "e1" }) };
    const input = { video: "dQw4w9WgXcQ", language: "es" as const };
    await expect(build({ outcome: "UNPLAYABLE", httpStatus: 404 }, base, ex).service.propose(actor, "e1", input)).rejects.toThrow(UnprocessableEntityException);
    await expect(build({ outcome: "UNAVAILABLE", reason: "x" }, base, ex).service.propose(actor, "e1", input)).rejects.toThrow(ServiceUnavailableException);
    const dup = { ...base, create: jest.fn().mockRejectedValue(new UniqueConstraintError({})) };
    await expect(build(OK, dup, ex).service.propose(actor, "e1", input)).rejects.toThrow(ConflictException);
  });

  it("aprueba re-verificando y registrando a quien aprueba", async () => {
    const r = row();
    const { service, oembed } = build(OK, { findByPk: jest.fn().mockResolvedValue(r) });
    const out = await service.approve({ id: "admin" } as AuthenticatedUser, "r1", { priority: 5 });
    expect(oembed.verify).toHaveBeenCalledWith("dQw4w9WgXcQ");
    expect(r.update).toHaveBeenCalledWith(expect.objectContaining({ status: "APPROVED", approvedBy: "admin", priority: 5 }));
    expect(out.status).toBe("APPROVED");
  });

  it("al aprobar un vídeo que ya no existe lo marca BROKEN y responde 409", async () => {
    const r = row();
    const { service } = build({ outcome: "UNPLAYABLE", httpStatus: 404 }, { findByPk: jest.fn().mockResolvedValue(r) });
    await expect(service.approve(actor, "r1", {})).rejects.toThrow(ConflictException);
    expect(r.update).toHaveBeenCalledWith(expect.objectContaining({ status: "BROKEN" }));
  });

  it("rechaza guardando el motivo y limpiando la aprobación", async () => {
    const r = row({ status: "APPROVED", approvedBy: "x" });
    const { service } = build(OK, { findByPk: jest.fn().mockResolvedValue(r) });
    await service.reject(actor, "r1", { reason: "mala calidad" });
    expect(r.update).toHaveBeenCalledWith({ status: "REJECTED", approvedBy: null, approvedAt: null, rejectedReason: "mala calidad" });
  });

  it("el job marca BROKEN solo lo irreproducible y no toca nada ante un fallo de red", async () => {
    const broken = row({ id: "a", status: "APPROVED" });
    const flaky = row({ id: "b", status: "APPROVED" });
    const fine = row({ id: "c", status: "APPROVED" });
    const findAll = jest.fn().mockResolvedValue([broken, flaky, fine]);
    const { service, oembed } = build(OK, { findAll });
    oembed.verify
      .mockResolvedValueOnce({ outcome: "UNPLAYABLE", httpStatus: 404 })
      .mockResolvedValueOnce({ outcome: "UNAVAILABLE", reason: "net" })
      .mockResolvedValueOnce(OK);
    await expect(service.verifyApprovedBatch(50, 1000)).resolves.toEqual({ examined: 3, broken: 1, skipped: 1 });
    expect(broken.update).toHaveBeenCalledWith(expect.objectContaining({ status: "BROKEN" }));
    expect(flaky.update).not.toHaveBeenCalled();
    expect(fine.update).toHaveBeenCalledWith(expect.not.objectContaining({ status: expect.anything() }));
  });

  it("agrupa los aprobados por ejercicio con español primero", async () => {
    const en = row({ id: "en", language: "en", status: "APPROVED" });
    const es = row({ id: "es", language: "es", status: "APPROVED" });
    const { service } = build(OK, { findAll: jest.fn().mockResolvedValue([en, es]) });
    const map = await service.listApprovedFor(["e1"]);
    expect(map.get("e1")?.map((v) => v.id)).toEqual(["es", "en"]);
    expect(map.get("e1")?.[0]).not.toHaveProperty("proposedBy");
  });
});
