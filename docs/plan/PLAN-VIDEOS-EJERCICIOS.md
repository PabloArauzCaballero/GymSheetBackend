# Plan — Vídeos de demostración por ejercicio (hombre y mujer)

Fecha: 2026-09-16 · Rama base: `dev` · Estado: **decidido y en ejecución** (ver §12)

Objetivo del documento: decidir **cómo se producen** 2.648 demostraciones (1.324 ejercicios ×
2 variantes) con la máxima calidad alcanzable, y dejar cerrada la parte técnica —formato,
nombres, carga y control de calidad— para que producir sea lo único que quede abierto.

Relacionado: [PLAN-MINIO-MEDIA.md](PLAN-MINIO-MEDIA.md) (almacén ya en marcha) y
[ADR-0010](../decisions/ADR-0010-minio-immutable-media.md) (los objetos no se borran nunca).

## 0. Lo que ya está resuelto en el repo

Verificado leyendo el código, no supuesto:

| Pieza | Estado |
|---|---|
| `training.exercise_media` | Admite `IMAGE`, `GIF` y `VIDEO`; guarda `url`, `thumbnailUrl`, `mimeType`, `width`, `height`, `checksumSha256`, `altText`, `attribution`, `license`, `isPrimary`, `sortOrder`, `status`, `metadata` (JSONB) |
| Alta de media | `POST /exercises/:id/media` (`createExerciseMediaSchema`), máximo **10 medios activos por ejercicio** (`exercise-media.service.ts`) |
| Orden de lectura | `isPrimary DESC, sortOrder ASC, createdAt ASC` (`exercise-media.repository.ts`) |
| Almacén | MinIO real en el VPS, bucket `gymsheet-media` versionado, listado anónimo denegado |
| Carpeta por ejercicio | `mediaTargetPrefix()` ya soporta `{ category: "ejercicios", exerciseId }` → clave `ejercicios/<exerciseId>/<sha256>.<ext>` |
| Catálogo | 1.324 ejercicios sembrados al arranque, con `target_muscle`, `secondary_muscles`, `body_part`, `category`, `required_equipment` e `instruction_steps.es` (4–11 pasos, media 5,8) |

Esos campos del catálogo son el guion: no hay que escribir de cero qué músculo resaltar ni
qué movimiento representar.

## 1. Objetivo y criterios de aceptación

Un vídeo es aceptable cuando cumple **todo** lo siguiente. Cualquier fallo es rechazo, no
observación.

1. **Técnica correcta**: postura inicial, agarre, recorrido articular y posición final
   coinciden con `instruction_steps.es` del propio ejercicio.
2. **Ángulo legible**: el plano muestra la articulación que trabaja. Tres cuartos frontal
   por defecto; lateral cuando el movimiento es sagital (sentadilla, peso muerto, press
   de banca).
3. **Repeticiones**: exactamente **2 repeticiones completas** y vuelta a la posición
   inicial, para que el bucle no invente una tercera a medias.
4. **Bucle limpio**: primer y último fotograma idénticos en posición y en iluminación.
5. **Músculos resaltados**: el agonista (`target_muscle`) en color primario y los
   secundarios (`secondary_muscles`) en un tono atenuado, con la misma paleta en todos.
6. **Dos variantes**: cuerpo masculino y femenino, mismo movimiento, mismo plano, misma
   duración. No es el mismo modelo recoloreado: proporciones y ejecución distintas.
7. **Equipo reconocible, no protagonista**: decisión del propietario (2026-09-16). Lo que
   se evalúa es el **cuerpo y el movimiento**; la máquina puede ir esbozada —silueta simple,
   sin logotipos ni detalle de fabricante— siempre que se entienda qué sujeta y dónde apoya
   quien entrena. Un banco, una polea o una barra mal dibujados no son motivo de rechazo; un
   agarre o un recorrido mal representados, sí. Esto abarata el modelado y concentra el
   esfuerzo donde está el valor: la ejecución.
8. **Sin audio, sin texto quemado, sin marca de agua.** El texto va en la interfaz, que es
   traducible; quemarlo en el vídeo lo congela en un idioma.

Cómo se revisa: §7.

## 2. Opciones de producción, comparadas

Los costes en dinero son **rangos sin verificar**: no he consultado tarifas hoy y las de
licencias dependen de negociación. Las horas sí están calculadas, y el método está a la
vista en §9 para poder discutirlo.

### (a) 3D propio — Blender

Personaje riggeado (MakeHuman/Mixamo para la base, Rigify para el control), capa muscular
como máscara de textura sobre el cuerpo, iluminación y cámara fijas por plantilla.

- **Calidad alcanzable**: alta y, sobre todo, **uniforme**. Es la única opción que da
  resaltado muscular real, no un dibujo encima.
- **Tiempo**: 80–120 h de montaje inicial, 120 h de biblioteca de patrones base, ~35 min
  por ejercicio de animación y ~10 min de variante. Total ≈ **1.370–1.470 h persona**.
- **Riesgo biomecánico**: medio y **controlable**: un error se corrige en la curva de
  animación y se re-renderiza.
- **Licencia**: propia. MakeHuman (CC0 para las mallas generadas) y Mixamo (uso permitido
  en producto, conviene releer sus términos antes de empezar) — **verificar por escrito**.
- **Mantenimiento**: barato. Un ejercicio nuevo reutiliza personaje, luces y patrón.

### (b) Captura de movimiento + render

Traje inercial (Rokoko, Xsens) sobre un atleta real, retargeting al personaje 3D de (a).

- **Calidad**: la más realista en el movimiento; hereda de (a) el resaltado muscular.
- **Tiempo**: 8–12 días de captura, 10–20 min de limpieza por clip (≈ 440–880 h) más el
  montaje de (a).
- **Riesgo**: deriva del pie y penetración con el equipo; cada clip necesita repaso.
- **Coste**: alquiler de traje + atleta + sala. **Sin verificar.**

### (c) Grabación con personas reales

Dos atletas, gimnasio propio, dos cámaras.

- **Calidad**: excelente en realismo. **No permite resaltar músculos** salvo añadiendo una
  ilustración 2D encima, que es otra producción entera (10–20 min por clip).
- **Tiempo**: ~14 días de rodaje a 100 ejercicios/día con ambos atletas, más 6–10 min de
  postproducción por clip (≈ 350 h). Con overlay anatómico, +440–880 h.
- **Riesgo**: alto en consistencia. Ropa, luz, encuadre y fatiga del atleta cambian entre
  jornadas, y el catálogo queda desigual.
- **Licencia**: hay que firmar cesión de imagen de cada atleta.

### (d) Generación por IA

Honestamente: **hoy no sirve para esto.** Los generadores de vídeo actuales fallan justo en
lo que aquí se evalúa:

- No mantienen **el mismo personaje** a lo largo de 2.648 clips.
- No respetan un **número exacto de repeticiones**; alargan o cortan el movimiento.
- Deforman **manos y agarre**, que es donde mira quien aprende un ejercicio.
- El **equipo se transforma** a mitad de clip (una barra se vuelve mancuerna).
- No hay control sobre **qué músculo se resalta**: no entienden anatomía, la imitan.

Usos donde sí encaja: fondos, tratamiento de color del póster, o bocetos de encuadre para
el equipo de animación. Nada que el socio vaya a ver como referencia técnica.

### (e) Licenciar una librería existente

Proveedores localizados en una búsqueda del 2026-09-16 (datos **tomados de su propia
publicidad, sin verificar** contra su contrato; la sesión se quedó sin búsquedas antes de
poder leer los términos):

| Proveedor | Lo que anuncia | Precio anunciado |
|---|---|---|
| Gym Animations | 7.000+ animaciones 3D, versión masculina y femenina, licencia comercial de por vida | sin precio en la búsqueda |
| Exercise Animatic | 2.600+ vídeos de ejercicio en 4K/HD, derechos comerciales no exclusivos | sin precio en la búsqueda |
| MoveKit | animaciones 3D con licencia comercial para apps | 4,99 $/clip; 149 $ por 104 ejercicios; 299 $ por 412 |
| VectorFit Exercises | pack gratuito solo para creación de contenido; producto requiere licencia comercial | gratis / de pago |

El catálogo actual ya viene de `free-exercise-db`, pero la licencia de sus **imágenes NO está
verificada** (corrección 2026-12-30, E03): el README de esa fuente pide no asumir dominio público
(issue #13). Las láminas cargadas figuran como `Sin verificar (free-exercise-db)` con
`metadata.licenseVerified=false` (migración `202612300301`), se reemplazan por láminas con licencia
verificada (`yarn db:media:exercise-stills`) y no se carga ninguna más de esa fuente.

**Lo que hay que confirmar por escrito antes de pagar nada**: (1) que la licencia permita
**auto-hospedar** los binarios en nuestro MinIO y servirlos desde la app, no solo incrustar
desde su CDN; (2) si incluye **resaltado muscular**; (3) si la variante femenina cubre el
catálogo entero o solo una parte; (4) qué pasa al cancelar: si los archivos ya descargados
siguen siendo usables.

- **Calidad**: buena y homogénea. Normalmente **sin variante femenina** y **sin resaltado
  muscular** configurable.
- **Tiempo**: días, no meses. Es la vía rápida.
- **Coste**: **sin verificar**; pedir presupuesto.
- **Riesgo**: contractual. Hay que confirmar por escrito que la licencia permite
  **auto-hospedar** los binarios en MinIO y redistribuirlos dentro de la app.

### Resumen

| Opción | Resaltado muscular | Dos variantes | Horas persona | Riesgo técnica | Licencia |
|---|---|---|---|---|---|
| (a) 3D propio | Sí, nativo | Sí | 1.370–1.470 | Medio, corregible | Propia |
| (b) Mocap + render | Sí, nativo | Sí | +440–880 sobre (a) | Medio | Propia |
| (c) Grabación real | Solo con overlay | Sí | 350 (+440–880) | Alto en consistencia | Cesión de imagen |
| (d) IA | No | No | — | **Inaceptable** | Dudosa |
| (e) Licencia | Normalmente no | Normalmente no | ~40 | Bajo | De terceros |

## 3. Recomendación

**Parche inmediato (días), en paralelo a todo lo demás:** activar la importación de las
imágenes libres que ya trae el catálogo (`EXERCISES_DATASET_IMPORT_MEDIA`, hoy en `false`)
y espejarlas a MinIO con `yarn db:media:mirror --apply`. Da una lámina por ejercicio, de
dominio público, sin producir nada. No cumple los criterios de §1, y no pretende hacerlo:
evita la pantalla vacía mientras se decide.

**Producción: opción (a), 3D propio, por fases.**

| Fase | Alcance | Entrega |
|---|---|---|
| V0 | Montaje: 2 personajes, shader de resaltado, plantilla de escena, pipeline ffmpeg y de carga | Un ejercicio completo de extremo a extremo, visible en la app |
| V1 | **Piloto de 20 ejercicios** (§3.1) | 80 piezas (20 × 2 variantes × 2 formatos), revisadas y firmadas |
| V2 | 200 ejercicios más frecuentes | Cubre la mayoría de las sesiones reales |
| V3 | Cola larga hasta 1.324 | Catálogo completo |

La decisión de seguir a V2 se toma **viendo V1 en el móvil**, no en una hoja de cálculo. Si
el piloto no convence, se ha gastado el 1,5 % del esfuerzo total.

### 3.1 Los 20 del piloto

Resueltos contra el catálogo real el 2026-09-16 (nombres exactos, en inglés, como están
sembrados). Elegidos por cobertura de patrón y de equipo, no por gusto: empuje horizontal y
vertical, tracción horizontal y vertical, bisagra de cadera, sentadilla, zancada, aislados de
brazo y hombro, gemelo y dos de core.

| # | Nombre en el catálogo | Equipo | Músculo objetivo |
|---|---|---|---|
| 1 | barbell full squat | barbell | glutes |
| 2 | barbell deadlift | barbell | glutes |
| 3 | barbell bench press | barbell | pectorals |
| 4 | barbell seated overhead press | barbell | delts |
| 5 | barbell bent over row | barbell | upper back |
| 6 | pull-up | body weight | lats |
| 7 | push-up | body weight | pectorals |
| 8 | ring dips | body weight | triceps |
| 9 | dumbbell lunge | dumbbell | glutes |
| 10 | barbell glute bridge | barbell | glutes |
| 11 | sled 45 degrees one leg press | sled machine | glutes |
| 12 | dumbbell biceps curl | dumbbell | biceps |
| 13 | cable triceps pushdown (v-bar) | cable | triceps |
| 14 | cable pulldown | cable | lats |
| 15 | dumbbell lateral raise | dumbbell | delts |
| 16 | cable rear delt row (stirrups) | cable | delts |
| 17 | barbell romanian deadlift | barbell | glutes |
| 18 | dumbbell standing calf raise | dumbbell | calves |
| 19 | weighted front plank | weighted | abs |
| 20 | russian twist | body weight | abs |

Tres sustituciones respecto al borrador, porque esos nombres no existen en el catálogo:
press militar de pie → `barbell seated overhead press`; hip thrust → `barbell glute bridge`
(mismo patrón de extensión de cadera); face pull → `cable rear delt row (stirrups)`.

Para obtener los identificadores en el entorno donde se vaya a cargar:

```sql
SELECT id, nombre, required_equipment, target_muscle
  FROM ejercicios
 WHERE data_source <> 'CUSTOM' AND estado = 'ACTIVO'
   AND lower(nombre) IN (
     'barbell full squat','barbell deadlift','barbell bench press',
     'barbell seated overhead press','barbell bent over row','pull-up','push-up','ring dips',
     'dumbbell lunge','barbell glute bridge','sled 45 degrees one leg press',
     'dumbbell biceps curl','cable triceps pushdown (v-bar)','cable pulldown',
     'dumbbell lateral raise','cable rear delt row (stirrups)','barbell romanian deadlift',
     'dumbbell standing calf raise','weighted front plank','russian twist')
 ORDER BY nombre;
```

## 4. Especificación técnica del asset

**Vídeo, no GIF.** Un GIF de 6 s a 1080×1080 pesa entre 8 y 15 MB, usa paleta de 256
colores —el degradado del resaltado muscular se corta en bandas— y no se puede pausar. El
modelo ya admite `VIDEO`.

| Parámetro | Valor |
|---|---|
| Relación y resolución | 1:1, **1080×1080** (encaja en tarjeta y en detalle sin recorte) |
| Fotogramas | 30 fps |
| Duración | 6 s, 2 repeticiones, bucle perfecto |
| Formato principal | MP4 H.264 High, CRF 23, `yuv420p`, `+faststart` |
| Formato alternativo | WebM AV1, CRF 35 |
| Póster | WebP 1080×1080, calidad 82, tomado en la contracción máxima |
| Audio | Ninguno (`-an`) |
| Máster | 1440×1440 sin comprimir o ProRes, **fuera de MinIO** (ver §4.2) |

### 4.1 Comandos exactos

> **Ojo:** en este Mac ffmpeg 9.0.1 está instalado pero **hoy no arranca**: falta
> `libx265.216.dylib`. Se arregla con `brew reinstall ffmpeg`. Verificado el 2026-09-16.

```bash
# MP4 H.264 (principal)
ffmpeg -i master.mov \
  -vf "scale=1080:1080:flags=lanczos,fps=30" \
  -c:v libx264 -profile:v high -level 4.0 -preset slow -crf 23 \
  -pix_fmt yuv420p -g 60 -keyint_min 60 -movflags +faststart -an \
  ejercicio-hombre.mp4

# WebM AV1 (alternativo; si falta libsvtav1, usar -c:v libvpx-vp9 -crf 32 -b:v 0)
ffmpeg -i master.mov \
  -vf "scale=1080:1080:flags=lanczos,fps=30" \
  -c:v libsvtav1 -crf 35 -preset 6 -pix_fmt yuv420p -an \
  ejercicio-hombre.webm

# Póster en el segundo 2,4 (contracción máxima de la primera repetición)
ffmpeg -ss 2.4 -i ejercicio-hombre.mp4 -frames:v 1 \
  -vf "scale=1080:1080:flags=lanczos" -c:v libwebp -quality 82 \
  ejercicio-hombre-poster.webp

# Comprobación antes de subir: duración, dimensiones y número de fotogramas
ffprobe -v error -select_streams v:0 \
  -show_entries stream=width,height,r_frame_rate,nb_frames \
  -show_entries format=duration,size -of json ejercicio-hombre.mp4
```

### 4.2 Presupuesto de almacenamiento

Método a la vista, para poder rehacerlo con otros valores:

- MP4 ≈ 2,5 Mbit/s × 6 s = 15 Mbit ≈ **1,9 MB**
- WebM ≈ 1,2 Mbit/s × 6 s = 7,2 Mbit ≈ **0,9 MB**
- Póster ≈ **0,12 MB**
- Por variante ≈ 2,9 MB · por ejercicio (2 variantes) ≈ **5,8 MB**
- Catálogo completo: 1.324 × 5,8 MB ≈ **7,7 GB**
- Margen por re-renderizados (25 % de las piezas, una vez) ≈ +1,9 GB → **presupuestar 10 GB**

Los **másteres no van a MinIO**: a ProRes 422 LT serían ~45 MB por pieza, 119 GB en total, y
el disco del VPS no los aguanta. Van a un disco externo con copia, fuera de este sistema.

Disco del VPS medido el 2026-09-16: 233 GB totales, 173 GB usados, **49 GB libres (79 %)**.
Los 10 GB entran, pero son la quinta parte de lo libre, y **B4 del plan de MinIO —respaldo y
alerta de disco— sigue pendiente**. Con inmutabilidad y versionado, el almacén solo crece.

### 4.3 Presupuesto de ancho de banda

- Una apertura de detalle con reproducción = 1,9 MB.
- 100 socios × 12 aperturas/día ≈ 2,3 GB/día ≈ **68 GB/mes**.
- Mitigación obligatoria en la app: en los listados solo el **póster** (0,12 MB), `preload="none"`,
  y el vídeo únicamente en la ficha del ejercicio.

## 5. Nombres y metadatos

Clave en MinIO, ya soportada por el puerto:

```
ejercicios/<exerciseId>/<sha256>.mp4
ejercicios/<exerciseId>/<sha256>.webm
ejercicios/<exerciseId>/<sha256>.webp     ← póster
```

El nombre es el SHA-256 del contenido, así que **la variante no se distingue por el nombre
del archivo** sino por la fila en base de datos. Eso es deliberado: el mismo binario subido
dos veces no se duplica.

**Cuatro filas por ejercicio**, no seis: el póster no ocupa fila propia, va en
`thumbnailUrl` de su vídeo. Con el límite de 10 medios activos quedan 6 huecos libres.

| Fila | `mediaType` | `metadata.variant` | `sortOrder` | `isPrimary` |
|---|---|---|---|---|
| MP4 hombre | `VIDEO` | `hombre` | 0 | **sí** |
| WebM hombre | `VIDEO` | `hombre` | 1 | no |
| MP4 mujer | `VIDEO` | `mujer` | 10 | no |
| WebM mujer | `VIDEO` | `mujer` | 11 | no |

```json
{
  "variant": "hombre",
  "renderVersion": 1,
  "loop": true,
  "durationMs": 6000,
  "reps": 2,
  "highlight": { "target": "abs", "secondary": ["obliques", "lower back"] },
  "reviewedBy": "<nombre del revisor>",
  "reviewedAt": "2026-10-01",
  "masterChecksum": "<sha256 del máster>"
}
```

- `externalId`: `gymsheet:<exerciseId>:<variant>:<formato>:v<renderVersion>` — es la clave
  natural para no crear filas duplicadas al reintentar una carga.
- `altText` (obligatorio, ≤ 500): «Demostración de {nombre} con {equipo}, versión
  {variante}. Trabaja {target_muscle}.»
- `license` y `attribution` **obligatorios aunque el contenido sea propio**:
  `license: "Propiedad de GymSheet"`, `attribution: "<estudio o autor>"`.
- La app elige variante por `metadata.variant` contra el género del perfil, y cae al
  `isPrimary` cuando no hay coincidencia o el perfil no lo declara.

## 6. Proceso de carga

1. Producción deja los archivos en `entregas/<exerciseId>/{hombre,mujer}.{mp4,webm,webp}`.
2. Se sube cada pieza por el endpoint multipart de subida de media de ejercicio, que guarda
   bajo `ejercicios/<exerciseId>/` y crea la fila.
3. **Idempotencia en dos capas**: la clave es el SHA-256 del contenido, así que repetir la
   subida reutiliza el objeto (`reused: true`); y el `externalId` evita la fila duplicada.
4. **Reemplazar una versión**: subir el archivo nuevo (clave nueva), poner la fila anterior
   en `status: INACTIVE` y crear la nueva con `renderVersion + 1`. **Nunca se edita la `url`
   de una fila existente**: se perdería el rastro de qué vio el socio. El objeto viejo
   permanece en MinIO para siempre (ADR-0010); es el coste que ya se aceptó.
5. `isPrimary` se recalcula al final de cada ejercicio, no por pieza suelta.

## 7. Control de calidad

Cada pieza pasa una revisión con esta lista. La revisa **alguien que sepa entrenar** —no hace
falta titulación, decisión del propietario (2026-09-16)— y su nombre queda en
`metadata.reviewedBy`. Lo que importa es que alguien distinto de quien animó mire la pieza
con la lista delante: el vídeo es una guía, no una prescripción médica.

- [ ] Posición inicial y final coinciden con `instruction_steps.es`
- [ ] Agarre y anchura de manos correctos
- [ ] Recorrido completo, sin acortar el rango
- [ ] Columna neutra donde corresponde; sin valgo de rodilla no intencionado
- [ ] Rodilla y codo siguen la trayectoria correcta
- [ ] Tempo estable, 2 repeticiones exactas
- [ ] Bucle sin salto en el primer fotograma
- [ ] Resaltado coincide con `target_muscle` y `secondary_muscles`
- [ ] Equipo mostrado = `required_equipment`
- [ ] Lado dominante correcto en ejercicios unilaterales

Rechazo: vuelve a animación con el punto exacto de la lista; se re-renderiza y sube como
`renderVersion + 1`. Se registra qué se rechazó y por qué, para no repetir el mismo fallo en
la cola larga.

## 8. Riesgos y límites

- **Enseñar mal una técnica.** Es el riesgo grave. Un peso muerto mal representado puede
  lesionar a quien lo copia. Por eso la revisión la firma alguien con titulación y por eso
  (d) queda descartada.
- **Coste y plazo reales.** 1.370–1.470 h no es un proyecto de una tarde; a una persona a
  tiempo completo son 8–9 meses. Decidir con ese número delante, no con el entusiasmo del
  piloto.
- **Crecimiento del almacén.** Inmutable y versionado: cada re-render suma para siempre. Sin
  la fase B4 del plan de MinIO (respaldo y alerta de disco), un descuido llena el disco del
  VPS y se lleva por delante todo lo demás.
- **Licencias de terceros.** Si se elige (e), confirmar por escrito el auto-hospedaje. Si se
  elige (a) con bases de Mixamo/MakeHuman, releer sus términos antes de la primera hora de
  trabajo.
- **Accesibilidad.** El vídeo sin `altText` útil deja fuera a quien usa lector de pantalla;
  el campo es obligatorio en el esquema, pero un texto vacío de contenido lo cumple sin
  servir. La descripción textual del ejercicio sigue siendo la fuente accesible principal.
- **Ancho de banda del VPS.** 68 GB/mes estimados con 100 socios; el Funnel de Tailscale no
  es una CDN. Si el uso crece, toca CDN delante de MinIO.

## 9. Estimaciones, con el método a la vista

Horas persona, opción (a):

| Concepto | Cálculo | Horas |
|---|---|---|
| Montaje inicial | Personajes + shader + escena + pipeline | 80–120 |
| Biblioteca de patrones | ~40 patrones × 3 h | 120 |
| Animación por ejercicio | 1.324 × 35 min | ~770 |
| Variante femenina | 1.324 × 10 min | ~220 |
| Revisión biomecánica | 2.648 × 4 min | ~177 |
| Carga y verificación | Automatizada | 8–16 |
| **Total** | | **1.375–1.423** |

Render: 2.648 piezas × 6 s × 30 fps = **476.640 fotogramas**. A 2 s/fotograma con GPU son
~265 h de máquina, paralelizables y sin ocupar a nadie. En CPU se va a más de 2.600 h, que
es el argumento para alquilar GPU o granja.

Por fases: V0 ≈ 200–240 h · V1 (20 ejercicios) ≈ 25 h · V2 (200) ≈ 190 h · V3 (resto) ≈ 950 h.

Coste en dinero: **no lo estimo aquí**. Depende de la tarifa del animador y de si se alquila
render. Con las horas de arriba y una tarifa cerrada, el cálculo es inmediato.

## 10. Bloqueos técnicos que hay que resolver antes de la primera carga

Los tres primeros son de código o configuración, y **hoy impedirían subir un vídeo**:

1. ~~HTTPS obligatorio.~~ **Resuelto** (844dd8b, migración
   `202609160003-exercise-media-plain-http`). Decisión del propietario: el almacén propio
   puede servirse por http plano. La restricción pasó a admitir `http://` además de
   `https://`, y sigue rechazando `file:`, `javascript:`, `data:` y rutas relativas.
   Verificado en el entorno de test con una carga real: HTTP 201, objeto en
   `ejercicios/<exerciseId>/<sha256>.gif` del bucket `gymsheet-media`, fila con proveedor S3
   y su variante. Antes del arreglo el mismo intento daba 500 y dejaba el binario huérfano.
   Riesgo aceptado: si algún día la web se sirve por HTTPS y el almacén sigue en HTTP, el
   navegador bloqueará el medio por contenido mixto; se arregla poniendo TLS al almacén, y la
   URL saldrá https sola.
2. ~~`MEDIA_ALLOWED_MIME` no admite vídeo.~~ **Resuelto** (da4c4e9): `EXERCISE_MEDIA_ALLOWED_MIME`
   incluye `video/mp4` y `video/webm`, con su extensión en el mapa cerrado de MIME.
3. ~~`MEDIA_UPLOAD_MAX_BYTES` por defecto son 5 MB.~~ **Resuelto** (da4c4e9):
   `EXERCISE_MEDIA_MAX_BYTES` = 50 MB por defecto, propio del media de ejercicio.
4. **B4 del plan de MinIO** (respaldo y alerta de disco) debería estar hecho antes de V2, no
   después.

## 11. Las tres decisiones que necesito del propietario

1. **Origen del contenido**: ¿3D propio (recomendado), mocap, grabación real, o licenciar?
   Todo lo demás depende de esta.
2. **Presupuesto y quién produce**: ¿equipo interno, freelance o estudio? Con una tarifa por
   hora, las estimaciones de §9 se convierten en cifra.
3. **Alcance**: ¿los 1.324 ejercicios, o los 200 más usados y la cola larga después? Mi
   recomendación es la segunda, midiendo el uso real antes de gastar 950 h en la cola.


## 12. Decisiones tomadas y estado de ejecución

Decisiones del propietario (2026-09-16), por la recomendación de este plan:

1. **Origen del contenido: 3D propio (opción a).** Descartadas la IA por riesgo biomecánico y
   la licencia de terceros por no traer variante femenina ni resaltado muscular.
2. **Alcance: por fases.** Piloto de 20 (§3.1), después los 200 más usados, y la cola larga
   solo si el piloto convence al verlo en el móvil.
3. **Presupuesto y quién produce: pendiente.** Es la única decisión que no se puede cerrar sin
   una tarifa por hora; las horas de §9 ya están calculadas.
4. **Foco del asset: el movimiento.** El equipo va esbozado (§1.7).
5. **HTTP admitido en el almacén propio** (2026-09-16): no se espera a tener certificado para
   empezar a cargar. Ver §10.1.
6. **Revisión sin titulación** (2026-09-16): la firma un revisor competente, no un titulado.
   Ver §7.
7. **Comprar una librería vuelve a estar sobre la mesa** (§2e): hay proveedores que anuncian
   variante masculina y femenina, que era lo que descartaba esa opción en la primera versión
   de este plan. Si el contrato permite auto-hospedar, cubre el catálogo en días en vez de en
   meses, y el 3D propio queda para lo que falte o para rehacer lo que no guste.

Estado de la parte que no necesita producción:

| Pieza | Estado |
|---|---|
| Carpeta por ejercicio en MinIO y subida multiparte | Hecho y desplegado en `dev` y `test` (da4c4e9 / eb16170) |
| Variante hombre/mujer en los metadatos | Hecho |
| Reintento idempotente de la carga | Hecho |
| Póster en `thumbnailUrl`, `externalId` canónico, comando de carga por lotes, validación con ffprobe | Hecho (7f5617b / c168075) |
| Reproducción en la app: variante por perfil, póster en listas, vídeo solo en la ficha | Hecho (d82acb6 / 90e2c26) |
| Carga contra el MinIO de test sin TLS | Hecho y verificado (844dd8b / 96fec35) |
| Producción de los 2.648 vídeos | **No la puede hacer una máquina.** Requiere animador 3D y revisión firmada por entrenador titulado |


## 13. Lo que ya se ve en la app (2026-09-16, verificado en test)

| Medida | Resultado |
|---|---|
| Ejercicios con lámina de demostración | **211 de 1.324** (antes 0) |
| Servidas desde nuestro MinIO | 211 de 211, en `ejercicios/<exerciseId>/` |
| Lectura pública de una lámina | HTTP 200, `image/jpeg` |
| Listado anónimo del bucket | HTTP 403 (sigue cerrado) |
| Reimportar el catálogo | 0 cambios: ya no deshace el espejo |

Origen: imágenes de `free-exercise-db`. **Corrección 2026-12-30: licencia sin verificar** (antes
se anotó «dominio público (Unlicense)» sin base: la licencia del repositorio cubre el código y los
datos, no la autoría de las fotos). Son fotos fijas del movimiento, no animaciones, y cubren solo lo
que casa por nombre y equipo. Quedan etiquetadas `Sin verificar` hasta reemplazarlas.

Cinco fallos encontrados por el camino, todos corregidos y desplegados:

1. **3 registros sin imagen tiraban el catálogo libre entero** (876 registros) → 0 láminas.
2. **El comando de espejo no recibía las credenciales de MinIO** → no arrancaba nunca con MinIO.
3. **La base exigía HTTPS** → la carga guardaba el objeto y fallaba la fila, dejando huérfanos.
4. **La política pública del bucket no incluía `ejercicios/`** → todas las láminas daban 403.
5. **Cada importación devolvía las láminas espejadas a su URL de GitHub.**

Por qué no más de 211: el emparejamiento exige mismo conjunto de palabras y mismo equipo.
Reglas más laxas llegaban a 300–960, pero medidas contra los catálogos reales casaban
ejercicios distintos («bench press» con «guillotine bench press», «standing twist» con
«seated twist»). Colgar la lámina de otro ejercicio enseña otro movimiento, así que se
descartaron; esas parejas quedaron fijadas en tests.

## 14. Los GIFs de movimiento del catálogo actual NO se pueden usar sin licencia

El dataset que alimenta el catálogo (`hasaneyldrm/exercises-dataset`) trae **un GIF animado
del movimiento para los 1.324 ejercicios**, que es justo lo que se busca. Pero su `LICENSE`
lo excluye de la licencia MIT, con estas palabras:

> «It DOES NOT cover the exercise media in the `images/` and `videos/` directories. That
> media is © Gym visual (https://gymvisual.com/) and is included here with the rights
> holder's written permission, at 180×180 resolution […] Cloning this repository does not
> grant you any license to the media; obtain your own from Gym visual.»

Consecuencias:

- **No se importan esos GIFs.** Por eso `EXERCISES_DATASET_MEDIA_LICENSE_CONFIRMED` sigue en
  `false`, y así debe quedarse hasta tener la licencia.
- **La vía más corta a tener movimiento en los 1.324 es comprar la licencia a Gym Visual.**
  Es el mismo contenido que el catálogo ya espera, con los mismos identificadores, así que el
  importador existente lo cargaría sin trabajo nuevo: activar la confirmación y lanzar la
  importación con `importMedia`.
- Lo que hay que pedirles por escrito: derecho a **auto-hospedar** en nuestro MinIO, la
  **resolución** que dan (la del repositorio es 180×180, pequeña para una ficha), si existe
  **variante femenina**, y el precio por catálogo completo.


## 15. Tres intentos de fabricar el movimiento con material libre, y por qué no bastan

Probado el 2026-09-16 sobre las fotos de `free-exercise-db` (dominio público), que traen
**dos posturas por ejercicio**: inicio y final.

| Intento | Técnica | Resultado |
|---|---|---|
| 1 | Fundido cruzado largo (0,75 s) entre ambas posturas | **Rechazado.** La mitad del tiempo se ven dos cuerpos superpuestos: efecto fantasma |
| 2 | Corte limpio (0,1 s) + acercamiento de cámara del 3 % | Nítido y digno, pero **sigue siendo dos fotos**: no hay recorrido intermedio |
| 3 | Fotogramas intermedios reales por flujo óptico (Farneback y DIS, OpenCV) | **Rechazado.** El torso rota unos 40° entre fotos; el flujo no lo sigue y deja doble torso y estelas |

Por qué el 3 falla, con números: el desplazamiento medio entre las dos fotos es de 9,6 px y
el máximo de 73 px sobre una imagen de 750×500. Eso no es un movimiento pequeño que se pueda
interpolar, es un cambio de postura con rotación y oclusión (un brazo tapa el torso en una y
no en la otra). Ningún método de flujo óptico inventa lo que no se ve en ninguna de las dos
imágenes.

También se revisó material libre alternativo: las ilustraciones de Everkinetic
(CC BY-SA 3.0, preservadas en `chaosbastler/opentraining-exercises`) son dibujos de línea en
blanco y negro, con dos posturas y **sin resaltado muscular**, y cubren unos pocos cientos de
ejercicios. Sirven como lámina, no como demostración animada de calidad.

**Conclusión, sin rodeos**: con material de dominio público se puede llegar a una lámina
correcta o a una animación de dos posturas. **No** se puede llegar a lo que pide §1 —recorrido
real, dos variantes, músculos resaltados— sin comprar una licencia o producir el 3D. Toda la
tubería técnica ya está lista y verificada para recibir ese material el día que exista.
