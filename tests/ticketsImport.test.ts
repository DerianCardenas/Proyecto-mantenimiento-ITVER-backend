import { describe, it, expect } from 'vitest';
import { parseFechaEs, detectLocation } from '../src/modules/tickets/ticketsImport.service';

describe('ticketsImport', () => {
  it('convierte fechas en español', () => {
    expect(parseFechaEs('01 de Junio de 2026')).toBe('2026-06-01');
    expect(parseFechaEs('25 de Mayo de 2026')).toBe('2026-05-25');
    expect(parseFechaEs('basura')).toBeNull();
  });
  it('detecta edificio y aula', () => {
    expect(detectLocation('Revisar clima del E104 no enfría')).toEqual({ edificio: 'E', aula: '104' });
    expect(detectLocation('falla en edificio K')).toEqual({ edificio: 'K', aula: null });
    expect(detectLocation('cambio de toner')).toEqual({ edificio: null, aula: null });
  });
});
