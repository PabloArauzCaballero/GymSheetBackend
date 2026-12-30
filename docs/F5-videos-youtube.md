# F5 · Vídeos de YouTube con crédito

- Tabla `training.exercise_video_refs` (migración `202612300401`). Solo `APPROVED` llega a las apps, como campo **opcional** `videos` del detalle `GET /exercises/:id` (español primero). No se tocan los enums `provider`/`status` de `media`.
- Propuesta: `POST /exercises/:id/video-proposals` (`{ video: id|URL, language: es|en, startSeconds?, endSeconds? }`), máx. 20 pendientes por cuenta, verificada con oEmbed. Queda `PROPOSED`.
- Cola (SYSTEM_ADMIN, que es quien tiene `catalog:write` desde la franja 7d): `GET /admin/exercise-videos?status=`, `POST /admin/exercise-videos/:id/approve|reject` (auditados). Al aprobar se re-verifica y se refresca el crédito.
- Job `worker:exercise-videos-verify` (perfil `workers` en Coolify): reverifica lo aprobado y marca `BROKEN` solo lo que YouTube declara irreproducible (401/403/404); un fallo de red no cambia nada.
- Siembra: `yarn db:videos:seed --file=videos.json [--apply]`. Sin `--apply` solo verifica con oEmbed. Manifiesto: `{ "proposals": [{ "exercise": "<nombre|nombreEs|uuid>", "video": "<id|URL>", "language": "es", "priority": 100 }] }`. Nada se publica sin aprobación.

## Texto para la política de privacidad

> **Vídeos de YouTube.** Algunos ejercicios muestran vídeos tutoriales de YouTube incrustados mediante el reproductor de privacidad mejorada (youtube-nocookie.com). Al reproducir un vídeo, YouTube (Google LLC) puede recibir tu dirección IP y datos del dispositivo y aplicarse sus condiciones. Usamos YouTube API Services; al reproducir un vídeo aceptas las [Condiciones de servicio de YouTube](https://www.youtube.com/t/terms) y la [Política de privacidad de Google](https://policies.google.com/privacy). No reproducimos nada automáticamente y los vídeos solo se cargan cuando los abres.
