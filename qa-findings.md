# QA Findings — SGM-ITVER backend

## Anti-patrones recurrentes

| Patrón | Frecuencia | Riesgo | Archivos ejemplo |
|--------|------------|--------|------------------|
| Imagen Docker inicia `dist/index.js` sin etapa de compilación | alta en despliegue | El contenedor entra en crash loop | `Dockerfile` |
| Bootstrap SQL destructivo usado como comando de migración | alta en despliegue | Pérdida de datos si se reutiliza en una BD inicializada | `migrations/001_initial_schema.sql`, `package.json` |
| Variables con fallbacks inseguros | media | Un despliegue incompleto intenta usar credenciales conocidas o localhost | `src/config/database.ts`, `src/config/auth.ts`, `scripts/seed.ts` |
| Scripts operativos fuera del build TypeScript | media | No están disponibles en una imagen de producción sin `tsx` | `scripts/*.ts`, `tsconfig.json` |
| Upload de Multer sin límite configurado | baja | Consumo excesivo de memoria ante archivos grandes | `src/modules/documents/documents.routes.ts` |

## Deuda técnica identificada

- [x] Actualizar Multer 1.x y revisar las alertas de seguridad de dependencias. (2026-11-28: Multer 2, zod 4, pdfjs 6, qs/body-parser → `npm audit` 0 vulnerabilidades. Ver ADR-002.)
- [x] Aplicar un límite real de 10 MB en Multer, no solo validación de tipo. (2026-11-28: `limits.fileSize` + filtro MIME + errores 413/400.)
- [x] Rechazar fallbacks de secretos en modo producción.
- [x] Añadir pruebas automatizadas para RLS, autenticación y migraciones. (2026-11-28: Vitest, 41 tests.)
- [x] Revisar `snakeToCamel` para valores anidados no planos y fechas. (2026-11-28: recursivo, preserva arrays de primitivos, fechas y Buffers.)

## Áreas sin cobertura de tests

Cubiertas con Vitest (2026-11-28), con cliente de BD mockeado donde aplica:

- [x] Autenticación (JWT, bcrypt, middleware, cambio de contraseña a nivel servicio).
- [x] Contexto RLS por petición (`dbContext`: set_config, commit/rollback).
- [x] Defensas del runner de migraciones (ledger, baseline seguro, idempotencia).
- [x] DTOs de tickets/auth/técnicos y transformador snake/camel.

Pendiente (requiere BD/servicios en vivo, fuera del alcance unitario):

- [ ] Pruebas de integración end-to-end de RLS contra PostgreSQL real.
- [x] Upload/download contra S3 (Backblaze) real verificado 2026-12-02.

## Verificación de despliegue 001

- Imagen multietapa construida y arrancada desde un contexto limpio.
- Migraciones verificadas en primera y segunda ejecución, además de rechazo seguro sobre una base parcial sin ledger.
- Railway ejecutó 001–003, seed idempotente y provisión de `sgm_app`.
- Smoke tests productivos: `/health`, login y listado autenticado de tickets.
- Advertencia observada: AWS SDK v3 dejará de soportar Node 20 en publicaciones posteriores a enero de 2027; planificar actualización a Node 22.
