-- Permisos por técnico para crear/editar tickets (los asigna el admin).
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS can_create_tickets BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_edit_tickets BOOLEAN NOT NULL DEFAULT false;
