# ADR-002: Remediación de deuda técnica (upgrades y pruebas)

> Fecha: 2026-11-28
> Estado: aceptado

## Contexto

`qa-findings.md` y las memorias registraban deuda técnica acumulada: alertas de
`npm audit` (incluidas severidad alta), Multer 1.x sin límite real de tamaño,
`snakeToCamel` que perdía datos anidados y ausencia total de pruebas
automatizadas. Varias correcciones requerían upgrades breaking sobre un servicio
ya en producción, por lo que se decidió abordarlas con verificación explícita.

## Decisión

1. **Upgrades de dependencias** (resuelven las 4 alertas de `npm audit` → 0):
   - `zod` 3 → 4. Cambios aplicados: `errorMap` → `error` en enums, `ZodError.errors`
     → `ZodError.issues` en los controllers, y `validateSync` ahora es genérico
     para conservar el tipo de salida del schema.
   - `pdfjs-dist` 3 → 6 (ESM puro). Como el backend compila a CommonJS, el build
     legacy se carga con un import dinámico real (`new Function('…','return import(…)')`)
     para evitar que `tsc` lo degrade a `require()`.
   - `multer` 1 → 2 con `@types/multer` 2.
   - `qs`/`body-parser` vía `npm audit fix` no destructivo.
2. **Multer**: límite real de 10 MB (`limits.fileSize`), un solo archivo, filtro de
   MIME alineado con el frontend (`pdf/jpg/png/doc/docx`) y traducción de errores de
   Multer a respuestas HTTP 413/400 en vez de 500 genérico.
3. **`snakeToCamel`**: reescrito recursivo que preserva arrays de primitivos,
   fechas anidadas (→ ISO), `null`/`undefined` y Buffers.
4. **Pruebas**: se adopta **Vitest** (`@types/node` alineado a 22 para su peer).
   Cobertura de DTOs (zod 4), auth (JWT, bcrypt, middleware, servicio con BD mockeada),
   RLS (`dbContext`), migraciones (defensas del runner) y transformador snake/camel.
   El runner de migraciones se refactorizó para exportar sus funciones puras y
   ejecutar `main()` solo con `require.main === module`.

## Consecuencias

- `npm audit` reporta 0 vulnerabilidades (producción y dev).
- Nueva dependencia de desarrollo (Vitest); no afecta la imagen de producción.
- Las subidas de documentos ahora rechazan de forma controlada archivos grandes o
  de tipo no permitido.
- Las migraciones quedan cubiertas por pruebas sin requerir una BD en vivo.

## Spec relacionada

Remediación transversal sobre `specs/001-railway-production-deploy/`; no cambia el
contrato HTTP salvo las nuevas respuestas 413/400 en upload de documentos.
