import { resolveEnginePoolFile, seedExerciseTrainingTraits, traitsCoverage } from "./exercise-training-traits.seed";

describe("seedExerciseTrainingTraits", () => {
  it("no lanza si el pool no existe: informa cero y deja arrancar el API", async () => {
    const sequelize = { query: jest.fn() } as never;
    const result = await seedExerciseTrainingTraits(sequelize, {} as never, "no/existe/engine-pool.json");
    expect(result).toEqual({ total: 0, matched: 0, unmatched: [] });
  });

  it("resolveEnginePoolFile prefiere la ruta junto al módulo (dist) y cae al repositorio", () => {
    expect(resolveEnginePoolFile(() => true, ["/dist/boot/p.json", "/repo/p.json"])).toBe("/dist/boot/p.json");
    expect(resolveEnginePoolFile((p) => p === "/repo/p.json", ["/dist/boot/p.json", "/repo/p.json"])).toBe("/repo/p.json");
    expect(resolveEnginePoolFile(() => false, ["/a", "/b"])).toBeNull();
  });

  it("encuentra el pool real del repositorio", () => {
    expect(resolveEnginePoolFile()).not.toBeNull();
  });

  it("traitsCoverage mide la fraccion enlazada y trata el pool vacio como 0", () => {
    expect(traitsCoverage({ total: 10, matched: 9 })).toBe(0.9);
    expect(traitsCoverage({ total: 0, matched: 0 })).toBe(0);
  });
});
