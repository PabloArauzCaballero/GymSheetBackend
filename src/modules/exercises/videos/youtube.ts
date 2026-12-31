/**
 * Utilidades puras de YouTube. Todo lo que llega de fuera (URL pegada por una
 * persona, id de un manifiesto) pasa por aquí antes de tocar la base o la red:
 * solo sale un id de 11 caracteres y URLs que construimos nosotros, así que
 * ninguna entrada puede dirigir la petición de oEmbed a otro host.
 */
export const YOUTUBE_VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

const WATCH_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);

/** Acepta un id suelto o una URL `watch?v=`, `youtu.be/`, `/embed/`, `/shorts/`. */
export function parseYoutubeVideoId(input: string): string | null {
  const text = input.trim();
  if (YOUTUBE_VIDEO_ID.test(text)) return text;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();
  let candidate: string | null = null;
  if (host === "youtu.be") {
    candidate = url.pathname.split("/")[1] ?? null;
  } else if (WATCH_HOSTS.has(host)) {
    const segments = url.pathname.split("/").filter(Boolean);
    if (segments[0] === "watch") candidate = url.searchParams.get("v");
    else if (segments[0] === "embed" || segments[0] === "shorts" || segments[0] === "live") {
      candidate = segments[1] ?? null;
    }
  }
  return candidate && YOUTUBE_VIDEO_ID.test(candidate) ? candidate : null;
}

export function youtubeWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

export function youtubeOembedUrl(videoId: string): string {
  return `https://www.youtube.com/oembed?url=${encodeURIComponent(youtubeWatchUrl(videoId))}&format=json`;
}

/** Los enlaces de canal que guardamos solo pueden apuntar a youtube.com. */
export function isYoutubeChannelUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "www.youtube.com" || url.hostname === "youtube.com");
  } catch {
    return false;
  }
}
