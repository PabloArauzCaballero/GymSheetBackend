import { Injectable, Logger } from "@nestjs/common";
import { isYoutubeChannelUrl, youtubeOembedUrl } from "./youtube";

export type OembedVerification =
  | { outcome: "OK"; title: string; channelName: string; channelUrl: string }
  /** 404: borrado o privado. 401/403: la persona dueña no permite incrustarlo. */
  | { outcome: "UNPLAYABLE"; httpStatus: number }
  /** Red caída, 5xx, 429 o respuesta ilegible: no prueba nada sobre el vídeo. */
  | { outcome: "UNAVAILABLE"; reason: string };

const TIMEOUT_MS = 6000;
const MAX_NAME = 160;

/**
 * Verifica un vídeo con el endpoint oEmbed de YouTube (sin clave de API). La
 * URL se construye aquí a partir de un id ya validado y no se siguen
 * redirecciones, así que no hay forma de convertirlo en SSRF.
 */
@Injectable()
export class YoutubeOembedClient {
  private readonly logger = new Logger(YoutubeOembedClient.name);

  async verify(videoId: string): Promise<OembedVerification> {
    let response: Response;
    try {
      response = await fetch(youtubeOembedUrl(videoId), {
        signal: AbortSignal.timeout(TIMEOUT_MS),
        redirect: "error",
      });
    } catch (error: unknown) {
      return { outcome: "UNAVAILABLE", reason: error instanceof Error ? error.name : "UnknownError" };
    }
    if (response.status === 401 || response.status === 403 || response.status === 404) {
      return { outcome: "UNPLAYABLE", httpStatus: response.status };
    }
    if (!response.ok) return { outcome: "UNAVAILABLE", reason: `http_${response.status}` };

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return { outcome: "UNAVAILABLE", reason: "invalid_json" };
    }
    const data = (body ?? {}) as Record<string, unknown>;
    const channelName = typeof data.author_name === "string" ? data.author_name.trim().slice(0, MAX_NAME) : "";
    const channelUrl = typeof data.author_url === "string" ? data.author_url : "";
    if (!channelName || !isYoutubeChannelUrl(channelUrl)) {
      this.logger.warn({ event: "exercise_videos.oembed_unexpected_shape" });
      return { outcome: "UNAVAILABLE", reason: "unexpected_shape" };
    }
    const title = typeof data.title === "string" ? data.title.trim().slice(0, 300) : "";
    return { outcome: "OK", title, channelName, channelUrl: channelUrl.slice(0, 300) };
  }
}
