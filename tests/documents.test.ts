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
