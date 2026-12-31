import { isYoutubeChannelUrl, parseYoutubeVideoId, youtubeOembedUrl } from "./youtube";

describe("parseYoutubeVideoId", () => {
  const id = "dQw4w9WgXcQ";

  it.each([
    id,
    `https://www.youtube.com/watch?v=${id}&t=10s`,
    `https://youtu.be/${id}?si=abc`,
    `https://m.youtube.com/watch?v=${id}`,
    `https://www.youtube.com/embed/${id}`,
    `https://www.youtube-nocookie.com/embed/${id}`,
    `https://www.youtube.com/shorts/${id}`,
  ])("extrae el id de %s", (input) => {
    expect(parseYoutubeVideoId(input)).toBe(id);
  });

  it.each([
    "",
    "corto",
    "https://evil.example.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
    "javascript:alert(1)",
    "https://www.youtube.com/watch?v=../../etc/passwd",
    "ftp://youtu.be/dQw4w9WgXcQ",
  ])("rechaza %p", (input) => {
    expect(parseYoutubeVideoId(input)).toBeNull();
  });
});

describe("youtubeOembedUrl", () => {
  it("siempre apunta a youtube.com y codifica la URL del vídeo", () => {
    const url = new URL(youtubeOembedUrl("dQw4w9WgXcQ"));
    expect(url.origin).toBe("https://www.youtube.com");
    expect(url.pathname).toBe("/oembed");
    expect(url.searchParams.get("url")).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  });
});

describe("isYoutubeChannelUrl", () => {
  it("solo acepta https en youtube.com", () => {
    expect(isYoutubeChannelUrl("https://www.youtube.com/@canal")).toBe(true);
    expect(isYoutubeChannelUrl("http://www.youtube.com/@canal")).toBe(false);
    expect(isYoutubeChannelUrl("https://youtube.com.evil.example/@canal")).toBe(false);
    expect(isYoutubeChannelUrl("no es url")).toBe(false);
  });
});
