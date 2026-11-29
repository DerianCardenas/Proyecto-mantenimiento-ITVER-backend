// ============================================================
// Transformer between DB snake_case and API camelCase
// Transparent conversion layer for all DB rows
// ============================================================

// Map of DB columns (snake_case) to API fields (camelCase)
const snakeToCamelCache = new Map<string, string>();

function toCamel(str: string): string {
  if (snakeToCamelCache.has(str)) return snakeToCamelCache.get(str)!;
  const result = str.replace(/(_\w)/g, (match) => match[1].toUpperCase());
  snakeToCamelCache.set(str, result);
  return result;
}

// Recursively converts any value, preserving primitives, arrays (incl. arrays
// of primitives), Dates (→ ISO string) y objetos anidados. Antes los arrays de
// primitivos y los nulos anidados se perdían (se devolvía `{}`).
function convert(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(convert);
  // Buffer/typed arrays y otros objetos no-planos se devuelven tal cual.
  if (Buffer.isBuffer(value) || ArrayBuffer.isView(value)) return value;
  if (typeof value !== 'object') return value;
  // Solo re-mapeamos las claves de objetos planos.
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return value;

  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    result[toCamel(key)] = convert(val);
  }
  return result;
}

// Convert a single object's keys from snake_case to camelCase (recursivo).
export function snakeToCamel(obj: Record<string, unknown>): Record<string, unknown> | Record<string, unknown>[] {
  return convert(obj) as Record<string, unknown> | Record<string, unknown>[];
}

// Convert an array of objects
export function snakeToCamelArray(arr: Record<string, unknown>[]): Record<string, unknown>[] {
  return arr.map((item) => snakeToCamel(item) as Record<string, unknown>);
}

// For simple key mapping in SQL queries
export const columnMap = {
  // users
  user_id: 'id',
  username: 'username',
  email: 'email',
  password_hash: 'passwordHash',
  role: 'role',
  full_name: 'fullName',
  is_active: 'isActive',
  created_at: 'createdAt',
  updated_at: 'updatedAt',
  // tickets
  ticket_id: 'id',
  title: 'title',
  description: 'description',
  building_id: 'buildingId',
  building_name: 'buildingName',
  technician_name: 'technicianName',
  attention_date: 'attentionDate',
  recommendations: 'recommendations',
  observations: 'observations',
  status: 'status',
  priority: 'priority',
  created_by: 'createdBy',
  assigned_to: 'assignedTo',
  // ticket_documents
  document_id: 'id',
  file_key: 'fileKey',
  original_name: 'originalName',
  mime_type: 'mimeType',
  file_size: 'fileSize',
  uploaded_by: 'uploadedBy',
  uploaded_at: 'uploadedAt',
} as const;
