import { describe, it, expect } from 'vitest';
import { isAllowedMimeType, MAX_FILE_SIZE } from '../src/modules/documents/documents.routes';

describe('Multer: límite y filtro de tipos', () => {
  it('el límite es exactamente 10 MB', () => {
    expect(MAX_FILE_SIZE).toBe(10 * 1024 * 1024);
  });

  it('acepta los tipos del formulario (pdf/jpg/png/doc/docx)', () => {
    for (const mime of [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ]) {
      expect(isAllowedMimeType(mime)).toBe(true);
    }
  });

  it('rechaza tipos peligrosos o no soportados', () => {
    for (const mime of ['application/x-msdownload', 'text/html', 'image/svg+xml', 'application/zip']) {
      expect(isAllowedMimeType(mime)).toBe(false);
    }
  });
});

import { checkTechnicianEvidence, technicianCanDelete } from '../src/modules/documents/documents.service';
describe('checkTechnicianEvidence', () => {
  const db = (n: number) => ({ query: async () => ({ rows: [{ n }] }) });
  it('solo acepta fotos JPG/PNG de hasta 5 MB y máximo 5', async () => {
    expect(await checkTechnicianEvidence('t', 'u', { mimetype: 'application/pdf', size: 10 }, db(0))).toMatchObject({ status: 400 });
    expect(await checkTechnicianEvidence('t', 'u', { mimetype: 'image/png', size: 5 * 1024 * 1024 + 1 }, db(0))).toMatchObject({ status: 413 });
    expect(await checkTechnicianEvidence('t', 'u', { mimetype: 'image/jpeg', size: 1000 }, db(5))).toMatchObject({ status: 422 });
    expect(await checkTechnicianEvidence('t', 'u', { mimetype: 'image/jpeg', size: 1000 }, db(4))).toBeNull();
  });
});

describe('technicianCanDelete', () => {
  it('permite borrar en pending/in_progress y en resolved solo si queda otra evidencia', async () => {
    expect(await technicianCanDelete('d1', 'u1', { query: async () => ({ rowCount: 1, rows: [{ status: 'in_progress', own_count: 1 }] }) })).toBe(true);
    expect(await technicianCanDelete('d1', 'u1', { query: async () => ({ rowCount: 1, rows: [{ status: 'resolved', own_count: 2 }] }) })).toBe(true);
    expect(await technicianCanDelete('d1', 'u1', { query: async () => ({ rowCount: 1, rows: [{ status: 'resolved', own_count: 1 }] }) })).toBe(false);
    expect(await technicianCanDelete('d1', 'u1', { query: async () => ({ rowCount: 0, rows: [] }) })).toBe(false);
  });
});
