import * as dotenv from "dotenv";
import { z } from "zod";
import { antibotEnvironmentShape, refineAntibotEnvironment } from "./antibot-env";
import { businessKycEnvironmentShape, refineBusinessKycEnvironment } from "./business-kyc-env";
import { businessListingsEnvironmentShape, refineBusinessListingsEnvironment } from "./business-listings-env";
import { businessOrdersEnvironmentShape, refineBusinessOrdersEnvironment } from "./business-orders-env";
import { identityEnvironmentShape, refineIdentityEnvironment } from "./identity-env";
import { mediaEnvironmentShape, refineMediaEnvironment } from "./media-env";
import { privacyEnvironmentShape, refinePrivacyEnvironment } from "./privacy-env";

// dotenv v17 prints an unstructured banner to stdout on load, which corrupts
// the structured JSON log stream this service emits. Values are never logged.
dotenv.config({ quiet: true });

type JwtDurationUnit = "ms" | "s" | "m" | "h" | "d" | "w" | "y";
export type JwtDuration = `${number}${JwtDurationUnit}`;

export const environmentBooleanSchema = z.preprocess((rawValue) => {
  if (typeof rawValue === "boolean") return rawValue;
  if (typeof rawValue !== "string") return rawValue;
  const normalizedValue = rawValue.trim().toLowerCase();
  if (["true", "1", "yes", "on"].includes(normalizedValue)) return true;
  if (["false", "0", "no", "off"].includes(normalizedValue)) return false;
  return rawValue;
}, z.boolean());

const commaSeparatedListSchema = z.string().transform((rawValue) =>
  rawValue
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean),
);
const jwtDurationSchema = z
  .string()
  .trim()
  .regex(/^\d+(?:ms|s|m|h|d|w|y)$/)
  .transform((duration) => duration as JwtDuration);
const optionalUrlSchema = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().url().optional(),
);
const optionalSecretSchema = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().min(32).optional(),
);
// Deployment platforms (Coolify, Docker, k8s) commonly materialize an unset
// optional variable as an empty string rather than omitting it entirely; a
// bare `.optional()` still runs its validators against "" and rejects it.
const optionalNonEmptyStringSchema = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().trim().min(1).optional(),
);
const optionalEmailSchema = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().trim().email().optional(),
);

export const environmentSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    PORT: z.coerce.number().int().positive().max(65535).default(3000),
    API_PREFIX: z.string().trim().min(1).default("api/v1"),
    CORS_ORIGINS: commaSeparatedListSchema.prefault("http://localhost:5173"),
    TRUST_PROXY: environmentBooleanSchema.default(false),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(1),
    REQUEST_BODY_LIMIT: z
      .string()
      .regex(/^\d+(kb|mb)$/i)
      .default("1mb"),
    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .default("info"),
    BUSINESS_TIME_ZONE: z
      .string()
      .trim()
      .min(3)
      .max(80)
      .default("America/La_Paz"),
    /**
     * Gimnasio al que se adscriben las cuentas nuevas cuando el cliente no
     * declara uno, y bajo el que se agrupan las cuentas sin `tenant_id` propio
     * al resolver aislamiento entre gimnasios (directorio, conexiones, chat).
     *
     * Instalación multi-tenant: siempre resuelve a un valor (por defecto
     * `"default"`), así ninguna cuenta sin tenant explícito queda "sin filtro"
     * y visible a cualquier otro gimnasio — ese fue el hueco de seguridad que
     * esto cierra. Cambiarlo solo tiene sentido si además se migran los
     * `tenant_id` existentes; no lo uses como toggle de "una sola marca".
     */
    DEFAULT_TENANT_ID: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z
        .string()
        .trim()
        .toLowerCase()
        .regex(/^[a-z0-9][a-z0-9-]*$/)
        .max(60)
        .default("default"),
    ),
    /**
     * Prefijo de nombre de las rutinas de pruebas automáticas (smoke, carga).
     * Si está definido, el catálogo público, el oficial y «Para ti» no muestran
     * rutinas cuyo nombre empiece por él (10_CORRECCIONES §C6). Vacío = sin filtro.
     */
    CATALOG_HIDDEN_NAME_PREFIX: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().trim().min(2).max(40).optional(),
    ),
    /**
     * Optional bearer token required by GET /health/metrics. When unset the
     * endpoint stays open, preserving existing scrape configurations; the
     * recommended deployment sets it or restricts the route at network level.
     */
    METRICS_SCRAPE_TOKEN: optionalSecretSchema,

    DB_HOST: z.string().trim().min(1),
    DB_PORT: z.coerce.number().int().positive().max(65535).default(5432),
    DB_NAME: z.string().trim().min(1),
    DB_USER: z.string().trim().min(1),
    DB_PASSWORD: z.string().min(1),
    DB_SSL: environmentBooleanSchema.default(false),
    DB_SSL_REJECT_UNAUTHORIZED: environmentBooleanSchema.default(true),
    DB_LOGGING: environmentBooleanSchema.default(false),
    DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
    DB_POOL_MIN: z.coerce.number().int().min(0).max(20).default(0),
    DB_POOL_ACQUIRE_MS: z.coerce
      .number()
      .int()
      .min(1000)
      .max(120000)
      .default(30000),
    DB_POOL_IDLE_MS: z.coerce
      .number()
      .int()
      .min(1000)
      .max(120000)
      .default(10000),
    DB_CONNECT_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1000)
      .max(60000)
      .default(10000),
    DB_STATEMENT_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1000)
      .max(120000)
      .default(15000),

    JWT_ACCESS_SECRET: z.string().min(64),
    JWT_ACCESS_EXPIRES_IN: jwtDurationSchema.default("15m"),
    /**
     * Vida del token de suplantación (`POST /auth/impersonate-tenant`). Corta a
     * propósito: una suplantación es un estado excepcional y no debe
     * convertirse en un modo pegajoso que alguien olvide que tiene puesto. El
     * refresh tampoco la hereda.
     */
    JWT_IMPERSONATION_EXPIRES_IN: jwtDurationSchema.default("15m"),
    JWT_REFRESH_SECRET: z.string().min(64),
    /** Clave estable e independiente para descifrar medios históricos del chat. */
    CHAT_MEDIA_ENCRYPTION_KEY: optionalSecretSchema,
    JWT_REFRESH_EXPIRES_IN: jwtDurationSchema.default("180d"),
    JWT_ISSUER: z.string().trim().min(3).default("gym-sheet-api"),
    JWT_AUDIENCE: z.string().trim().min(3).default("gym-sheet-web"),

    BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(10).max(14).default(12),
    RATE_LIMIT_TTL_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .max(3600)
      .default(60),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().max(10000).default(100),
    AUTH_RATE_LIMIT_MAX: z.coerce
      .number()
      .int()
      .positive()
      .max(100)
      .default(10),
    /**
     * Tráfico anónimo (directorio público de gimnasios): el límite general
     * está pensado para cuentas ya autenticadas, y una landing pensada para
     * indexarse necesita un techo más alto que el de login/registro.
     */
    PUBLIC_RATE_LIMIT_MAX: z.coerce
      .number()
      .int()
      .positive()
      .max(1000)
      .default(60),
    /**
     * Opens `POST /business/signup` (ADR-0020). Off by default: the business
     * legal texts must be signed by the lawyer first. While they are
     * placeholders the signup stays closed in production even if this is on.
     */
    BUSINESS_SIGNUP_ENABLED: environmentBooleanSchema.default(false),
    /** Per-client limit of `GET /public/handles/:handle/availability` per `RATE_LIMIT_TTL_SECONDS`. */
    HANDLE_AVAILABILITY_RATE_LIMIT_MAX: z.coerce.number().int().positive().max(1000).default(30),
    GATEWAY_ENABLED: environmentBooleanSchema.default(true),
    /**
     * Optional Redis connection for shared rate-limit counters. When unset the
     * throttler keeps per-process in-memory counters, which means the effective
     * limit multiplies by the number of instances. Required in any horizontally
     * scaled deployment; see REDIS_REQUIRED to fail fast instead of degrading.
     */
    REDIS_URL: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z
        .string()
        .url()
        .refine(
          (value) =>
            value.startsWith("redis://") || value.startsWith("rediss://"),
          "REDIS_URL must use the redis:// or rediss:// scheme.",
        )
        .optional(),
    ),
    /**
     * When true, startup fails if REDIS_URL is absent. Prevents a multi-instance
     * deployment from silently falling back to per-process rate limiting.
     */
    REDIS_REQUIRED: environmentBooleanSchema.default(false),
    REDIS_CONNECT_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(500)
      .max(30000)
      .default(5000),

    WORKER_POLL_INTERVAL_MS: z.coerce
      .number()
      .int()
      .min(100)
      .max(60000)
      .default(1000),
    WORKER_BATCH_SIZE: z.coerce.number().int().min(1).max(500).default(50),
    WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(50).default(5),
    WORKER_LOCK_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(5000)
      .max(3600000)
      .default(300000),
    WORKER_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(20).default(5),
    /**
     * Retention window for the outbox prune command (`db:outbox:prune`). Only
     * COMPLETED jobs whose `processed_at` is older than this are eligible for
     * deletion; every other state is left untouched. The command is opt-in and
     * dry-runs unless invoked with `--apply`.
     */
    OUTBOX_RETENTION_DAYS: z.coerce.number().int().min(1).max(3650).default(30),
    OUTBOX_PRUNE_BATCH_SIZE: z.coerce
      .number()
      .int()
      .min(1)
      .max(100000)
      .default(1000),
    REMINDER_SCAN_INTERVAL_MS: z.coerce
      .number()
      .int()
      .min(60000)
      .max(86400000)
      .default(3600000),
    /**
     * Purga de stories caducadas (`worker:stories-purge`). Cada pasada borra
     * como mucho `STORIES_PURGE_BATCH_SIZE` filas y, si el lote sale lleno,
     * encadena otro sin esperar; el intervalo solo separa las pasadas ociosas.
     */
    STORIES_PURGE_INTERVAL_MS: z.coerce
      .number()
      .int()
      .min(60000)
      .max(86400000)
      .default(3600000),
    /**
     * Cierre semanal de programas (`worker:programs-week-close`). El cierre es
     * idempotente, así que la frecuencia solo decide cuánto tarda en
     * reflejarse una semana vencida (el lunes, a la primera pasada).
     */
    PROGRAM_WEEK_CLOSE_INTERVAL_MS: z.coerce
      .number()
      .int()
      .min(60000)
      .max(86400000)
      .default(3600000),
    /**
     * Verificación de vídeos de YouTube aprobados (`worker:exercise-videos-verify`):
     * cada pasada revisa con oEmbed hasta `..._BATCH_SIZE` vídeos cuya última
     * verificación tiene más de `..._RECHECK_AFTER_HOURS` y marca BROKEN los
     * que YouTube ya no sirve.
     */
    EXERCISE_VIDEOS_VERIFY_INTERVAL_MS: z.coerce
      .number()
      .int()
      .min(60000)
      .max(86400000)
      .default(21600000),
    EXERCISE_VIDEOS_VERIFY_BATCH_SIZE: z.coerce.number().int().min(1).max(200).default(50),
    EXERCISE_VIDEOS_RECHECK_AFTER_HOURS: z.coerce.number().int().min(1).max(720).default(168),
    /**
     * Recuperación silenciosa del cierre semanal. Una semana cuyo fin quedó a más
     * de estos días se cierra sin avisos ni bonos ni cambio de multiplicador: es
     * lo que pasa con el trabajo atrasado la primera vez que se enciende. `0` la
     * desactiva y todo se cierra como siempre.
     */
    PROGRAM_WEEK_CLOSE_RECOVERY_DAYS: z.coerce
      .number()
      .int()
      .min(0)
      .max(3650)
      .default(14),
    STORIES_PURGE_BATCH_SIZE: z.coerce
      .number()
      .int()
      .min(1)
      .max(5000)
      .default(200),
    NOTIFICATION_DELIVERY_PROVIDER: z
      .enum(["IN_APP", "HTTP_GATEWAY", "MOCK"])
      .default("IN_APP"),
    NOTIFICATION_GATEWAY_URL: optionalUrlSchema,
    RECOMMENDATIONS_URL: optionalUrlSchema,
    RECOMMENDATIONS_SERVICE_TOKEN: optionalSecretSchema,
    NOTIFICATION_GATEWAY_SECRET: optionalSecretSchema,
    NOTIFICATION_GATEWAY_ALLOWED_HOSTS: commaSeparatedListSchema.prefault(""),
    NOTIFICATION_GATEWAY_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1000)
      .max(60000)
      .default(10000),

    /**
     * Push al NAVEGADOR (ADR-0011). Es independiente de Expo a propósito: el
     * push al móvil no necesita configuración porque las credenciales viven en
     * el proyecto de EAS, y el del navegador exige un par VAPID propio de este
     * despliegue. `DISABLED` es la forma explícita de decir «aquí no hay push
     * web»; pedir `VAPID` sin claves detiene el arranque (lo comprueba
     * `createWebPushTransport`, que es donde el fallo es accionable), sin
     * fallback silencioso.
     *
     * El par se genera UNA vez por despliegue con
     * `npx web-push generate-vapid-keys`. Cambiarlo invalida todas las
     * suscripciones existentes: el navegador ata cada una a la clave pública con
     * la que se creó.
     */
    WEB_PUSH_TRANSPORT: z.enum(["DISABLED", "VAPID"]).default("DISABLED"),
    /** `mailto:` o `https:` de contacto; lo exige RFC 8292 para poder avisar de abusos. */
    VAPID_SUBJECT: optionalNonEmptyStringSchema,
    /** Clave pública (base64url). Es pública por diseño: el navegador la necesita. */
    VAPID_PUBLIC_KEY: optionalNonEmptyStringSchema,
    VAPID_PRIVATE_KEY: optionalSecretSchema,
    /**
     * Allowlist SSRF de servicios de push. El `endpoint` de una suscripción lo
     * elige el cliente, así que sin esta lista el backend haría peticiones a la
     * URL que le mandaran (ver `web-push-endpoint.ts`). Un navegador cuyo
     * servicio no esté aquí no puede suscribirse: añadirlo es una decisión de
     * despliegue, no algo que se cuele solo.
     */
    WEB_PUSH_ALLOWED_HOSTS: commaSeparatedListSchema.prefault(
      "fcm.googleapis.com,updates.push.services.mozilla.com,web.push.apple.com",
    ),
    WEB_PUSH_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1000)
      .max(60000)
      .default(10000),
    /**
     * Cuánto guarda el servicio de push un aviso para un navegador cerrado. Un
     * día: más allá, el aviso que aparece al abrir el portal ya no es noticia, y
     * la bandeja in-app sigue teniéndolo de todas formas.
     */
    WEB_PUSH_TTL_SECONDS: z.coerce
      .number()
      .int()
      .min(0)
      .max(2419200)
      .default(86400),

    /**
     * Cómo salen los correos. `LOG` los escribe en el registro con el cuerpo
     * completo —imprescindible para recorrer el flujo de recuperación en local
     * sin un buzón—, y por eso mismo está prohibido en producción: un PIN en
     * los registros es una credencial en los registros.
     */
    MAIL_TRANSPORT: z.enum(["LOG", "SMTP", "GMAIL"]).default("LOG"),
    MAIL_FROM: optionalEmailSchema,
    MAIL_SMTP_HOST: optionalNonEmptyStringSchema,
    MAIL_SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
    MAIL_SMTP_USER: optionalNonEmptyStringSchema,
    MAIL_SMTP_PASSWORD: optionalNonEmptyStringSchema,
    MAIL_SMTP_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1000)
      .max(60000)
      .default(10000),

    /**
     * Gmail por OAuth2. Se usa el refresh token en vez de una contraseña de
     * aplicación porque Google la revoca en cuanto la cuenta cambia de
     * política, y porque un token acotado a enviar correo no da acceso al
     * buzón.
     */
    GMAIL_CLIENT_ID: optionalNonEmptyStringSchema,
    GMAIL_CLIENT_SECRET: optionalNonEmptyStringSchema,
    GMAIL_REFRESH_TOKEN: optionalNonEmptyStringSchema,
    GMAIL_FROM_EMAIL: optionalEmailSchema,

    /**
     * Vida del PIN de recuperación. Corta a propósito: es el único intervalo en
     * el que una credencial de seis cifras vale para entrar en una cuenta.
     */
    PASSWORD_RESET_PIN_TTL_MINUTES: z.coerce
      .number()
      .int()
      .min(1)
      .max(60)
      .default(10),
    /** Intentos fallidos antes de quemar el PIN. Seis cifras se prueban solas. */
    PASSWORD_RESET_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(20).default(5),

    EXERCISES_DATASET_ENABLED: environmentBooleanSchema.default(false),
    EXERCISES_DATASET_JSON_URL: z
      .string()
      .url()
      .default(
        "https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/data/exercises.json",
      ),
    EXERCISES_DATASET_ALLOWED_HOSTS: commaSeparatedListSchema.prefault(
      "raw.githubusercontent.com",
    ),
    EXERCISES_DATASET_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1000)
      .max(60000)
      .default(15000),
    EXERCISES_DATASET_MAX_RESPONSE_BYTES: z.coerce
      .number()
      .int()
      .min(1024)
      .max(52428800)
      .default(25000000),
    EXERCISES_DATASET_BATCH_SIZE: z.coerce
      .number()
      .int()
      .min(1)
      .max(500)
      .default(100),
    EXERCISES_DATASET_MIN_RECORDS: z.coerce
      .number()
      .int()
      .min(1)
      .max(5000)
      .default(1000),
    EXERCISES_DATASET_REFRESH_INTERVAL_MS: z.coerce
      .number()
      .int()
      .min(3600000)
      .max(604800000)
      .default(86400000),
    EXERCISES_DATASET_REFRESH_RETRY_MS: z.coerce
      .number()
      .int()
      .min(60000)
      .max(86400000)
      .default(3600000),
    EXERCISES_DATASET_IMPORT_MEDIA: environmentBooleanSchema.default(false),
    EXERCISES_DATASET_MEDIA_LICENSE_CONFIRMED:
      environmentBooleanSchema.default(false),
    EXERCISES_OPEN_MEDIA_ENABLED: environmentBooleanSchema.default(false),
    EXERCISES_OPEN_MEDIA_JSON_URL: z
      .string()
      .url()
      .default(
        "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json",
      ),
    EXERCISES_OPEN_MEDIA_BASE_URL: z
      .string()
      .url()
      .default(
        "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/",
      ),
    /**
     * Fuente canónica del catálogo de ejercicios en el arranque (ADR-0006, opción b):
     * `seeders` aplica un snapshot local si existe; `github` delega en el worker del
     * dataset. Sin fallback silencioso: `github` exige EXERCISES_DATASET_ENABLED=true.
     */
    CANONICAL_EXERCISES_SOURCE: z
      .enum(["seeders", "github"])
      .default("seeders"),
    SEED_ADMIN_EMAIL: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().email().optional(),
    ),
    SEED_ADMIN_PASSWORD: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().min(12).max(128).optional(),
    ),
    /**
     * Cuenta de plataforma (`SYSTEM_ADMIN`) para la consola de sistema.
     *
     * Opcional a propósito y sin valor por defecto: es un credencial
     * supra-gimnasio, y una instalación que no lo pida explícitamente no debe
     * acabar con una cuenta capaz de operar sobre todos los gimnasios porque
     * un seeder la creó sola.
     */
    SEED_SYSTEM_ADMIN_EMAIL: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().email().optional(),
    ),
    SEED_SYSTEM_ADMIN_PASSWORD: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().min(12).max(128).optional(),
    ),
    SEED_SYSTEM_ADMIN_FULL_NAME: z
      .string()
      .trim()
      .min(2)
      .max(180)
      .default("GymSheet Platform Administrator"),
    SEED_ADMIN_FULL_NAME: z
      .string()
      .trim()
      .min(2)
      .max(180)
      .default("GymSheet Administrator"),
    SEED_MOCK_PASSWORD: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().min(12).max(128).optional(),
    ),
    /**
     * Cuenta de sistema global usada como chat fijo "GYM SHEET Corporativo"
     * en la lista de conversaciones de cada usuario. Opcional a propósito:
     * sin ella, ese chat simplemente no se crea (no hay fallback silencioso
     * a una cuenta que nadie sembró).
     */
    SEED_SYSTEM_CORPORATE_EMAIL: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().email().optional(),
    ),
    SEED_SYSTEM_CORPORATE_PASSWORD: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().min(12).max(128).optional(),
    ),
    SEED_SYSTEM_CORPORATE_FULL_NAME: z
      .string()
      .trim()
      .min(2)
      .max(180)
      .default("GYM SHEET Corporativo"),

    /**
     * Almacenamiento de media (arquitectura de puertos y adaptadores). `local`
     * persiste en disco vía el adaptador Multer; `minio` en un almacén
     * S3-compatible auto-hospedado: el catálogo es inmutable (ADR-0010) y el
     * contenido de las personas se borra de verdad (ADR-0017);
     * `cloudinary`/`s3` requieren su adaptador implementado (hoy detienen el
     * arranque, sin fallback silencioso).
     */
    MEDIA_STORAGE_PROVIDER: z
      .enum(["local", "minio", "cloudinary", "s3"])
      .default("local"),
    MEDIA_STORAGE_LOCAL_ROOT: z.string().trim().min(1).default("storage/media"),
    MEDIA_STORAGE_PUBLIC_BASE_URL: z
      .string()
      .url()
      .default("http://localhost:3000/media"),
    MEDIA_UPLOAD_MAX_BYTES: z.coerce
      .number()
      .int()
      .min(1024)
      .max(52428800)
      .default(5242880),
    MEDIA_ALLOWED_MIME: commaSeparatedListSchema.prefault(
      "image/jpeg,image/png,image/webp,image/gif",
    ),
    /**
     * Adjuntos de chat (fotos/video/audio, incluida la vista única): límite
     * propio y tipos MIME propios respecto de `MEDIA_ALLOWED_MIME`.
     */
    CHAT_MEDIA_MAX_BYTES: z.coerce
      .number()
      .int()
      .min(1024)
      .max(104857600)
      .default(26214400),
    /**
     * Umbral (ms) desde el cual cada petición deja un registro estructurado
     * `http.request` con `duration_ms`, ruta (plantilla) y estado, para medir
     * p50/p95 por ruta. 0 registra todas; el defecto solo las lentas.
     */
    HTTP_DURATION_LOG_MS: z.coerce.number().int().min(0).max(600000).default(500),
    /**
     * Clave de GIPHY para el buscador de GIFs y stickers de los comentarios.
     * Sin ella el buscador responde vacío (los comentarios siguen funcionando).
     */
    GIPHY_API_KEY: z.string().trim().optional(),
    CHAT_MEDIA_ALLOWED_MIME: commaSeparatedListSchema.prefault(
      "image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,audio/mp4",
    ),
    /**
     * Demostraciones de ejercicio: límite y tipos propios.
     *
     * Un vídeo de técnica en alta calidad pesa mucho más que una foto de perfil
     * (`MEDIA_UPLOAD_MAX_BYTES`, 5 MB) y es contenido administrado, no subido
     * por un socio. Se admite WebM además de MP4 porque es el formato en el que
     * un mismo clip pesa la mitad, y el catálogo se sirve a móvil.
     */
    EXERCISE_MEDIA_MAX_BYTES: z.coerce
      .number()
      .int()
      .min(1024)
      .max(209715200)
      .default(52428800),
    EXERCISE_MEDIA_ALLOWED_MIME: commaSeparatedListSchema.prefault(
      "image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm",
    ),
    /** Allowlist SSRF de orígenes desde los que `db:media:mirror` puede descargar. */
    MEDIA_MIRROR_ALLOWED_HOSTS: commaSeparatedListSchema.prefault(
      "images.unsplash.com,raw.githubusercontent.com",
    ),
    MEDIA_MIRROR_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1000)
      .max(60000)
      .default(15000),
    /**
     * Conexión al almacén MinIO. Sólo se exigen cuando
     * `MEDIA_STORAGE_PROVIDER=minio` (lo comprueba el factory al construir el
     * adaptador, que es donde el fallo es accionable).
     *
     * `MINIO_ENDPOINT` es el HOST interno del servidor (p. ej. el alias de
     * Compose `minio`), no la URL pública: por dónde escribe la API y por dónde
     * leen los navegadores son cosas distintas — lo público es
     * `MEDIA_STORAGE_PUBLIC_BASE_URL`.
     */
    MINIO_ENDPOINT: optionalNonEmptyStringSchema,
    MINIO_PORT: z.coerce.number().int().min(1).max(65535).default(9000),
    MINIO_USE_SSL: environmentBooleanSchema.default(false),
    MINIO_ACCESS_KEY: optionalNonEmptyStringSchema,
    MINIO_SECRET_KEY: optionalSecretSchema,
    MINIO_BUCKET: z.string().trim().min(1).default("gymsheet-media"),
    MINIO_REGION: z.string().trim().min(1).default("us-east-1"),
    /** Credenciales opcionales para un futuro CloudinaryAdapter (no versionar valores). */
    CLOUDINARY_CLOUD_NAME: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().trim().min(1).optional(),
    ),
    CLOUDINARY_API_KEY: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().trim().min(1).optional(),
    ),
    CLOUDINARY_API_SECRET: optionalSecretSchema,
    CLOUDINARY_FOLDER: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().trim().min(1).optional(),
    ),
    ...antibotEnvironmentShape,
    ...identityEnvironmentShape,
    ...privacyEnvironmentShape,
    ...mediaEnvironmentShape,
    ...businessKycEnvironmentShape,
    ...businessListingsEnvironmentShape,
    ...businessOrdersEnvironmentShape,
  })
  .superRefine((configuration, context) => {
    refineAntibotEnvironment(configuration, context);
    refineIdentityEnvironment(configuration, context);
    refinePrivacyEnvironment(configuration, context);
    refineMediaEnvironment(configuration, context);
    refineBusinessKycEnvironment(configuration, context);
    refineBusinessListingsEnvironment(configuration, context);
    refineBusinessOrdersEnvironment(configuration, context);
    if (configuration.DB_POOL_MIN > configuration.DB_POOL_MAX)
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["DB_POOL_MIN"],
        message: "DB_POOL_MIN cannot be greater than DB_POOL_MAX.",
      });
    if (configuration.JWT_ACCESS_SECRET === configuration.JWT_REFRESH_SECRET)
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["JWT_REFRESH_SECRET"],
        message: "Access and refresh secrets must be different.",
      });
    if (
      configuration.NODE_ENV === "production" &&
      configuration.NOTIFICATION_DELIVERY_PROVIDER === "MOCK"
    )
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["NOTIFICATION_DELIVERY_PROVIDER"],
        message: "MOCK notification delivery is forbidden in production.",
      });
    if (
      configuration.NODE_ENV === "production" &&
      configuration.MAIL_TRANSPORT === "LOG"
    )
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["MAIL_TRANSPORT"],
        message:
          "The LOG mail transport prints message bodies, including reset PINs. It is forbidden in production.",
      });
    if (configuration.MAIL_TRANSPORT === "GMAIL") {
      if (
        !configuration.GMAIL_CLIENT_ID ||
        !configuration.GMAIL_CLIENT_SECRET ||
        !configuration.GMAIL_REFRESH_TOKEN ||
        !configuration.GMAIL_FROM_EMAIL
      )
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["GMAIL_CLIENT_ID"],
          message:
            "Gmail delivery requires client id, client secret, refresh token and sender address.",
        });
    }
    if (configuration.MAIL_TRANSPORT === "SMTP") {
      if (!configuration.MAIL_SMTP_HOST || !configuration.MAIL_FROM)
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["MAIL_SMTP_HOST"],
          message: "SMTP mail delivery requires a host and a sender address.",
        });
    }
    // La PRESENCIA de las claves la exige `createWebPushTransport` al arrancar,
    // para que el mensaje diga qué falta y cómo generarlo. Aquí sólo se valida
    // la FORMA del sujeto, que es lo que RFC 8292 acota y lo que un servicio de
    // push rechaza con un 400 imposible de diagnosticar desde el otro lado.
    if (
      configuration.VAPID_SUBJECT &&
      !/^(mailto:|https:\/\/)/u.test(configuration.VAPID_SUBJECT)
    )
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["VAPID_SUBJECT"],
        message: "VAPID_SUBJECT must be a mailto: address or an https:// URL.",
      });
    if (configuration.NOTIFICATION_DELIVERY_PROVIDER === "HTTP_GATEWAY") {
      if (
        !configuration.NOTIFICATION_GATEWAY_URL ||
        !configuration.NOTIFICATION_GATEWAY_SECRET
      )
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["NOTIFICATION_GATEWAY_URL"],
          message: "HTTP gateway delivery requires URL and secret.",
        });
      if (configuration.NOTIFICATION_GATEWAY_URL) {
        const url = new URL(configuration.NOTIFICATION_GATEWAY_URL);
        if (
          url.protocol !== "https:" ||
          !configuration.NOTIFICATION_GATEWAY_ALLOWED_HOSTS.includes(
            url.hostname,
          )
        )
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["NOTIFICATION_GATEWAY_URL"],
            message:
              "Notification gateway must use HTTPS and an allowlisted host.",
          });
      }
    }
    if (
      configuration.EXERCISES_DATASET_IMPORT_MEDIA &&
      !configuration.EXERCISES_DATASET_MEDIA_LICENSE_CONFIRMED
    )
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["EXERCISES_DATASET_MEDIA_LICENSE_CONFIRMED"],
        message:
          "Media import requires explicit confirmation of the applicable media license.",
      });
    if (configuration.REDIS_REQUIRED && !configuration.REDIS_URL)
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["REDIS_URL"],
        message: "REDIS_URL is required when REDIS_REQUIRED is enabled.",
      });
    if (
      configuration.CANONICAL_EXERCISES_SOURCE === "github" &&
      !configuration.EXERCISES_DATASET_ENABLED
    )
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["EXERCISES_DATASET_ENABLED"],
        message:
          "CANONICAL_EXERCISES_SOURCE=github requires EXERCISES_DATASET_ENABLED=true (no silent fallback).",
      });
    try {
      new Intl.DateTimeFormat("en-CA", {
        timeZone: configuration.BUSINESS_TIME_ZONE,
      }).format();
    } catch {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["BUSINESS_TIME_ZONE"],
        message: "BUSINESS_TIME_ZONE must be a valid IANA time zone.",
      });
    }
  });

const parsedEnvironment = environmentSchema.safeParse(process.env);
if (!parsedEnvironment.success)
  throw new Error(
    `Invalid environment variables: ${JSON.stringify(parsedEnvironment.error.flatten().fieldErrors)}`,
  );
export const env = parsedEnvironment.data;
