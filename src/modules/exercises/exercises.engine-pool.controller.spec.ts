import { ExercisesController } from './exercises.controller';
import { enginePoolEtag } from './engine-pool';

const pool = { version: "v1", exercises: [{ id: "a" }] } as never;

function setup() {
  const service = { getEnginePool: jest.fn().mockResolvedValue(pool) };
  const controller = new ExercisesController(service as never, {} as never);
  const response = { setHeader: jest.fn(), status: jest.fn() };
  return { controller, response };
}

describe("GET /exercises/engine-pool", () => {
  it("responde 200 con ETag y Cache-Control", async () => {
    const { controller, response } = setup();
    const result = await controller.getEnginePool(undefined, response as never);
    expect(result).toBe(pool);
    expect(response.setHeader).toHaveBeenCalledWith("ETag", enginePoolEtag(pool));
    expect(response.setHeader).toHaveBeenCalledWith("Cache-Control", expect.stringContaining("must-revalidate"));
    expect(response.status).not.toHaveBeenCalled();
  });

  it("responde 304 sin cuerpo con If-None-Match vigente", async () => {
    const { controller, response } = setup();
    const result = await controller.getEnginePool(enginePoolEtag(pool), response as never);
    expect(result).toBeUndefined();
    expect(response.status).toHaveBeenCalledWith(304);
  });
});
