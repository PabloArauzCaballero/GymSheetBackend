# F5 · Vídeos de YouTube con crédito

- Tabla `training.exercise_video_refs` (migración `202612300401`). Solo `APPROVED` llega a las apps, como campo **opcional** `videos` del detalle `GET /exercises/:id` (español primero). No se tocan los enums `provider`/`status` de `media`.
- Propuesta: `POST /exercises/:id/video-proposals` (`{ video: id|URL, language: es|en, startSeconds?, endSeconds? }`), máx. 20 pendientes por cuenta, verificada con oEmbed. Queda `PROPOSED`.
- Cola (SYSTEM_ADMIN, que es quien tiene `catalog:write` desde la franja 7d): `GET /admin/exercise-videos?status=`, `POST /admin/exercise-videos/:id/approve|reject` (auditados). Al aprobar se re-verifica y se refresca el crédito.
- Job `worker:exercise-videos-verify` (perfil `workers` en Coolify): reverifica lo aprobado y marca `BROKEN` solo lo que YouTube declara irreproducible (401/403/404); un fallo de red no cambia nada.
- Siembra: `yarn db:videos:seed --file=videos.json [--apply]`. Sin `--apply` solo verifica con oEmbed. Manifiesto: `{ "proposals": [{ "exercise": "<nombre|nombreEs|uuid>", "video": "<id|URL>", "language": "es", "priority": 100 }] }`. Nada se publica sin aprobación.

## Texto para la política de privacidad

> **Vídeos de YouTube.** Algunos ejercicios muestran vídeos tutoriales de YouTube incrustados mediante el reproductor de privacidad mejorada (youtube-nocookie.com). Al reproducir un vídeo, YouTube (Google LLC) puede recibir tu dirección IP y datos del dispositivo y aplicarse sus condiciones. Usamos YouTube API Services; al reproducir un vídeo aceptas las [Condiciones de servicio de YouTube](https://www.youtube.com/t/terms) y la [Política de privacidad de Google](https://policies.google.com/privacy). No reproducimos nada automáticamente y los vídeos solo se cargan cuando los abres.

## Decisiones y desviaciones (ronda 2)

- **Permiso de la cola.** El plan pedía `@RequirePermission('catalog:write')`. Ese decorador y la tabla de permisos desaparecieron en la franja 7d (ADR-0029); `catalog:write` equivale hoy a `SYSTEM_ADMIN`, así que la cola usa `@Roles(UserRole.SYSTEM_ADMIN)`, la misma puerta que `admin/exercises`. Cobertura: `exercise-videos.access.spec.ts` (sin base de datos) y `test/exercise-videos.e2e-spec.ts` (401 sin token, 403 para miembro y moderador, 200 para SYSTEM_ADMIN; necesita Postgres, no se ha ejecutado aún).
- **Versión de la política de privacidad.** El texto de arriba añade a YouTube (Google) como destinatario de datos. Si el dueño lo considera un cambio material hay que subir la versión PRIVACY (backend `legal-documents` y `legalVersionLabel` de `@gymsheet/domain`) para exigir reaceptación, y entonces actualizar la fecha de la página. Decisión técnica: mientras no se decida, la web publica el texto sin cambiar la versión ni la fecha `updatedAt`. **Pendiente de decisión del dueño antes de publicar.**
- **OTA y binarios sin WebView.** `runtimeVersion` usa la política `appVersion`, así que una actualización OTA llega a binarios que no traen `react-native-webview`. El reproductor móvil consulta el módulo nativo (`UIManager`/`TurboModuleRegistry`) antes de usarlo y está envuelto en un ErrorBoundary: sin módulo muestra «Verlo en YouTube». Aun así, al publicar la compilación EAS con el módulo conviene subir `version` en `app.json` para que la OTA con este JS solo llegue a binarios nuevos.

## Selección de librerías (library-selection)

- `react-native-webview` 13.16.1: es la versión de `bundledNativeModules` de Expo 57, así que es compatible sin parches. Mantenida activamente (react-native-webview), licencia MIT, requiere compilación nativa nueva (EAS). Coste de salida bajo: el reproductor móvil está aislado en `exercise-youtube-player.tsx` y cae a «Verlo en YouTube».
- `react-native-youtube-iframe` descartada: añade una capa sobre el mismo WebView, introduce controles y eventos propios y no permite fijar el `baseUrl`/Referer con la misma claridad. Una sola librería por responsabilidad.
- En web no se añade nada: iframe `youtube-nocookie.com` con CSP `frame-src`.

## Siembra: ambigüedad (ronda 3)

Si un nombre coincide con más de un ejercicio global activo, la siembra no crea la propuesta y lo lista en `ambiguous` del informe; hay que usar el uuid en el manifiesto.
