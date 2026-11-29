import { describe, it, expect } from 'vitest';
import { snakeToCamel, snakeToCamelArray } from '../src/utils/snakeCase';

describe('snakeToCamel', () => {
  it('convierte claves snake_case a camelCase', () => {
    const out = snakeToCamel({ user_id: '1', full_name: 'Ada' });
    expect(out).toEqual({ userId: '1', fullName: 'Ada' });
  });

  it('serializa fechas (incluidas anidadas) a ISO string', () => {
    const d = new Date('2026-01-02T03:04:05.000Z');
    const out = snakeToCamel({ created_at: d, meta_data: { updated_at: d } }) as Record<string, any>;
    expect(out.createdAt).toBe('2026-01-02T03:04:05.000Z');
    expect(out.metaData.updatedAt).toBe('2026-01-02T03:04:05.000Z');
  });

  it('preserva arrays de primitivos anidados (regresión: antes se perdían)', () => {
    const out = snakeToCamel({ tag_list: ['a', 'b'], counts: [1, 2, 3] }) as Record<string, any>;
    expect(out.tagList).toEqual(['a', 'b']);
    expect(out.counts).toEqual([1, 2, 3]);
  });

  it('recorre objetos anidados dentro de arrays', () => {
    const out = snakeToCamel({ items: [{ file_key: 'k1' }, { file_key: 'k2' }] }) as Record<string, any>;
    expect(out.items).toEqual([{ fileKey: 'k1' }, { fileKey: 'k2' }]);
  });

  it('preserva null y undefined anidados', () => {
    const out = snakeToCamel({ assigned_to: null, extra_field: undefined }) as Record<string, any>;
    expect(out.assignedTo).toBeNull();
    expect('extraField' in out).toBe(true);
    expect(out.extraField).toBeUndefined();
  });

  it('no convierte Buffers en objetos vacíos', () => {
    const buf = Buffer.from('hola');
    const out = snakeToCamel({ file_data: buf }) as Record<string, any>;
    expect(Buffer.isBuffer(out.fileData)).toBe(true);
    expect(out.fileData.toString()).toBe('hola');
  });

  it('snakeToCamelArray mapea una lista de filas', () => {
    const out = snakeToCamelArray([{ ticket_id: '1' }, { ticket_id: '2' }]);
    expect(out).toEqual([{ ticketId: '1' }, { ticketId: '2' }]);
  });
});
