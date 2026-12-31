import { z } from "zod";

type WithoutDefault<T> = T extends z.ZodDefault<infer Inner> ? Inner : T;

/**
 * Devuelve la forma sin los `.default()` del nivel superior de cada campo.
 *
 * En zod 4 `schema.partial()` envuelve cada campo en `ZodOptional`, pero el
 * `ZodDefault` interno sigue aplicando su valor cuando el campo falta. Un PATCH
 * derivado de un esquema de creacion debe ser parcial de verdad: si no, editar
 * un solo campo pisaria el resto con los defaults de creacion.
 */
export function withoutDefaults<T extends z.ZodRawShape>(shape: T): { [K in keyof T]: WithoutDefault<T[K]> } {
  const result: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(shape)) {
    result[key] = field instanceof z.ZodDefault ? field.unwrap() : field;
  }
  return result as { [K in keyof T]: WithoutDefault<T[K]> };
}
