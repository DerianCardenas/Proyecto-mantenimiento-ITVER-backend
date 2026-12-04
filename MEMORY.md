# Memoria de trabajo — SGM-ITVER Backend

Actualizada: 2026-12-03. Este archivo registra el estado operativo verificado en producción y decisiones clave del proyecto.

## Estado en producción (Railway)
- **Servicio Backend**: Publicado y activo en `https://captivating-tenderness-production-6777.up.railway.app/api`.
- **Base de datos**: PostgreSQL administrada en Railway.
- **Seguridad y Runtime**:
  - `Dockerfile` configurado en multi-etapa con **`node:22.23.4-alpine`** (actualizado el 2026-10-26 desde `node:20-alpine` tras la alerta crítica CVE-2026-111497 / Brotli RCE).
  - Archivo `.node-version` fijado en `22.23.4`.
  - El contenedor corre bajo el usuario de bajo privilegio `sgm_app` con permisos estrictos de RLS.
- **Pre-deploy**: Migraciones transaccionales (`db:migrate:prod`) y seed idempotente (`db:seed:prod`).
- **Healthcheck**: Endpoint `/health` validado por Railway antes de conmutar tráfico.
- **CORS**: Enlazado con el frontend de producción `https://hearty-caring-production.up.railway.app`.

## Deuda técnica remediada (2026-11-28)
- **Dependencias (npm audit: 0 vulnerabilidades)**: `zod` 3→4, `pdfjs-dist` 3→6 (ESM, cargado con import dinámico desde CommonJS), `multer` 1→2, `qs`/`body-parser` parcheados. `@types/node` alineado a 22.
- **Multer**: límite real de 10 MB, 1 archivo, filtro MIME (`pdf/jpg/png/doc/docx`) y errores 413/400 (antes 500).
- **`snakeToCamel`**: recursivo; preserva arrays de primitivos, fechas anidadas (ISO) y Buffers.
- **Pruebas**: Vitest, **41 tests** (DTOs zod 4, auth/JWT/bcrypt/middleware, RLS `dbContext`, defensas del runner de migraciones, snake/camel). `npm test`. El runner `migrate.ts` exporta sus funciones puras y guarda `main()` con `require.main === module`.
- Decisión registrada en ADR-002 (`decisions/0002-remediacion-deuda-tecnica.md`). No cambia el contrato HTTP salvo nuevas respuestas 413/400 en upload.

## Frontend relacionado
- Repositorio hermano `../Proyecto-mantenimiento-ITVER`.
- Desplegado en Railway con Railpack (`https://hearty-caring-production.up.railway.app`) y `.node-version` `22.23.4`.

## Catálogo de edificios y solicitudes PDF (2026-12-02)
- **S3 (Backblaze B2)** verificado: subida/descarga/borrado OK con bucket `mantenimiento-itver`; variables `S3_*` configuradas en Railway.
- **Migración 004**: catálogo oficial de 24 edificios del plano (A–Y sin I), nombre `X - Descripción corta`, `location` TEXT con la leyenda completa. Retiró los edificios genéricos de la semilla.
- **Migración 005**: columnas `folio` (único), `requester_name`, `requester_area`, `request_date`, `request_category`, `room` en `tickets`. El importador PDF las llena; un folio duplicado devuelve 409. Filtro `?folio=` en `GET /api/tickets`.
- **Fix**: `pdfjs-dist` 6 → `destroy()` está en el `loadingTask` (el importador fallaba desde el 28-nov).
- El importador infiere edificio/aula de la descripción (p.ej. "E104" → E, 104) y convierte la fecha a ISO.
- 004 y 005 se aplicaron a producción manualmente (SQL + ledger) para no ejecutar el `ALTER ROLE` del runner sin el `DB_PASSWORD` real.

## Estado y pendientes (2026-12-02)
- Migraciones aplicadas en Railway: 001–005. Local también. Producción y local sin tickets (limpiados a petición; adjuntos S3 borrados).
- Catálogo: 24 edificios (A–Y sin I). Migraciones aditivas; 004/005 se aplicaron con psql + ledger (sin `ALTER ROLE`).
- **Pendiente operativo**: desactivar TCP Proxy de Postgres en Railway y rotar la contraseña de `postgres` (se compartió en chat).
- **Pendiente técnico**: tests de integración RLS contra Postgres real; test del parser PDF dentro de Vitest (el `new Function` para import dinámico no funciona en su VM; se verifica a mano); AWS SDK v3 con Node 22 ya cubierto.
- Verificar tras el redeploy: `/health` y una importación real de PDF (los PDF de ejemplo `SolServ_(2/3).pdf`, folios 0044/0045).

## Rol técnico (2026-12-02)
- `POST/PUT/DELETE /api/tickets` solo admin. `PATCH /:id/status` para técnico: solo `in_progress`/`resolved`, solo tickets asignados a él, no sobre cerrados/cancelados, y `resolved` exige ≥1 documento con `uploaded_by` = técnico (422). Admin sin cambios.
- Técnico solo borra sus documentos mientras el ticket esté pending/in_progress.
- Nuevo filtro `?month=YYYY-MM` (por `created_at`) en `GET /tickets` y `/tickets/stats`. Tests: `tests/technicianStatus.test.ts` (48 pasan).
- Evidencia del técnico: solo JPG/PNG, ≤5 MB c/u, máx. 5 por ticket (validado en `documents.controller` vía `checkTechnicianEvidence`).

## Autoregistro y permisos por técnico (2026-12-02)
- Migración `006_technician_ticket_permissions.sql` aplicada en local y Railway: columnas `can_create_tickets` y `can_edit_tickets` (default `false`) en `users`.
- `POST /api/auth/signup`: autoregistro público de técnicos (`SignupTechnicianDto`, límite 5/hora por IP, rol `technician`, `must_change_password = false`, sin permisos extra).
- `POST/PUT /api/technicians`: el admin puede crear técnicos y asignar/editar `canCreateTickets` y `canEditTickets`.
- `requireTicketPermission('create' | 'edit')` en `POST /api/tickets` y `PUT /api/tickets/:id` (consulta en BD por petición). Un técnico con permiso crea tickets en `pending` asignados a sí mismo y al editar no puede modificar `status` ni `assignedTo` (cierre/completado sigue siendo exclusivo del admin). Tests: `tests/ticketPermissions.test.ts` (53 pasan).

## Fixes finales, evidencias y recuperación de contraseña (2026-12-03)
- **Migración `007_password_reset_and_rls_fix.sql`** aplicada en local y Railway (`schema_migrations`: `001`–`007`):
  - Corrige la política RLS `UPDATE` en `users` (`"Users can update own profile"`) para admitir `app.bypass_rls = 'true'` (antes `updateTechnician` bajo `FORCE RLS` afectaba 0 filas y devolvía 404 «Técnico no encontrado»). Además `technicians.controller.ts` ahora pasa `req.dbClient` a `updateTechnician` y `deactivateTechnician`.
  - Crea tabla `password_reset_tokens` (tokens SHA-256, expiración 60 min, `used_at`, RLS solo service, `GRANT` a `sgm_app`).
- **Evidencias (preview y borrado)**:
  - `s3.ts` soporta `ResponseContentDisposition` (`inline` / `attachment`); `getDocumentsByTicket` devuelve `previewUrl` inline para mostrar imágenes sin descargar.
  - `technicianCanDelete` permite al técnico eliminar sus propias evidencias en `pending`/`in_progress` y también en `resolved` siempre que le quede ≥1 evidencia propia (para corregir/reemplazar sin dejar un ticket resuelto sin fotos).
- **Login**: `LoginUserDto` aplica `trim().toLowerCase()` y `loginUser` consulta `LOWER(email) = LOWER($1)` (evita fallos en móvil por mayúscula inicial o espacio final).
- **Recuperación de contraseña**: `src/services/mail.service.ts` (soporta `BREVO_API_KEY` como opción gratuita principal 300/día y `RESEND_API_KEY`; en dev sin API key imprime el enlace en consola), `POST /api/auth/forgot-password` y `POST /api/auth/reset-password` con rate-limit en memoria.
- **Verificación**: `tsc --noEmit`, `npm run build`, `npx vitest run` (**9 archivos, 55 tests OK**).
- **Pendiente operativo en Railway**: configurar `BREVO_API_KEY`, `MAIL_FROM_EMAIL`, `MAIL_FROM_NAME` y `FRONTEND_URL` en el servicio backend; desactivar TCP Proxy público de Postgres y rotar la contraseña de `postgres`.
