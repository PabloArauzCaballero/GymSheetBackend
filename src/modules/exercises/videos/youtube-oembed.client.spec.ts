import { YoutubeOembedClient } from "./youtube-oembed.client";

function respond(status: number, body?: unknown): Response {
  return { status, ok: status >= 200 && status < 300, json: async () => body } as unknown as Response;
}

describe("YoutubeOembedClient", () => {
  const client = new YoutubeOembedClient();
  const fetchMock = jest.spyOn(globalThis, "fetch");
  afterEach(() => fetchMock.mockReset());
  afterAll(() => fetchMock.mockRestore());

  it("devuelve el crédito del canal cuando YouTube responde", async () => {
    fetchMock.mockResolvedValue(
      respond(200, { title: "Sentadilla", author_name: "Canal", author_url: "https://www.youtube.com/@canal" }),
    );
    await expect(client.verify("dQw4w9WgXcQ")).resolves.toEqual({
      outcome: "OK",
      title: "Sentadilla",
      channelName: "Canal",
      channelUrl: "https://www.youtube.com/@canal",
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url as string).toContain("https://www.youtube.com/oembed?");
    expect((init as RequestInit).redirect).toBe("error");
  });

  it.each([401, 403, 404])("%i significa irreproducible", async (status) => {
    fetchMock.mockResolvedValue(respond(status));
    await expect(client.verify("dQw4w9WgXcQ")).resolves.toEqual({ outcome: "UNPLAYABLE", httpStatus: status });
  });

  it("un 5xx, un 429 o un fallo de red no prueban nada sobre el vídeo", async () => {
    fetchMock.mockResolvedValueOnce(respond(503));
    await expect(client.verify("dQw4w9WgXcQ")).resolves.toMatchObject({ outcome: "UNAVAILABLE" });
    fetchMock.mockResolvedValueOnce(respond(429));
    await expect(client.verify("dQw4w9WgXcQ")).resolves.toMatchObject({ outcome: "UNAVAILABLE" });
    fetchMock.mockRejectedValueOnce(new Error("boom"));
    await expect(client.verify("dQw4w9WgXcQ")).resolves.toMatchObject({ outcome: "UNAVAILABLE" });
  });

  it("descarta un canal que no apunta a youtube.com", async () => {
    fetchMock.mockResolvedValue(respond(200, { title: "x", author_name: "Canal", author_url: "https://evil.test/c" }));
    await expect(client.verify("dQw4w9WgXcQ")).resolves.toMatchObject({ outcome: "UNAVAILABLE" });
  });
});
