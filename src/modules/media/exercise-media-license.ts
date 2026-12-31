/**
 * Licencias de las láminas de ejercicio.
 *
 * `yuhonas/free-exercise-db` se cargó como «Unlicense (public domain)», pero su
 * propio README pide no asumir dominio público (issue #13): la licencia del
 * repositorio cubre el código y los datos, no la autoría de las fotos. Hasta
 * que alguien verifique el origen de cada foto, esas filas se tratan como «sin
 * verificar» y se reemplazan por láminas con licencia comprobada.
 */
export const UNVERIFIED_FREE_EXERCISE_DB_LICENSE = 'Sin verificar (free-exercise-db)';

/** Origen que usan el importador y la migración de datos para identificar estas filas. */
export const FREE_EXERCISE_DB_SOURCE = 'yuhonas/free-exercise-db';

/**
 * ¿La licencia exige mostrar la atribución al usuario? CC BY (y derivadas) sí;
 * dominio público y licencias propias no. Se guarda en `metadata.attributionRequired`
 * al importar, para que las apps no tengan que interpretar el texto.
 */
export function licenseRequiresAttribution(license: string): boolean {
  return /^CC[\s-]BY\b/iu.test(license.trim());
}
