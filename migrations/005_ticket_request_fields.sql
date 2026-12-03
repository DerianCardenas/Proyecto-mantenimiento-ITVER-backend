-- Datos de la solicitud (formato ITV-AD-PO-002-01) como columnas propias,
-- para poder filtrar y buscar. Aditivo: tickets existentes quedan con NULL.
ALTER TABLE tickets
  ADD COLUMN IF NOT EXISTS folio VARCHAR(60),
  ADD COLUMN IF NOT EXISTS requester_name VARCHAR(150),
  ADD COLUMN IF NOT EXISTS requester_area VARCHAR(200),
  ADD COLUMN IF NOT EXISTS request_date DATE,
  ADD COLUMN IF NOT EXISTS request_category VARCHAR(100),
  ADD COLUMN IF NOT EXISTS room VARCHAR(50);

-- Un folio identifica una única solicitud: evita importar el mismo PDF dos veces.
CREATE UNIQUE INDEX IF NOT EXISTS uq_tickets_folio ON tickets (folio) WHERE folio IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tickets_request_date ON tickets (request_date);
