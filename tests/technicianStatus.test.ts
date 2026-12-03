import { describe, it, expect, vi } from 'vitest';
import { changeStatusAsTechnician, StatusChangeError } from '../src/modules/tickets/tickets.service';

const TECH = 'tech-1';

function mockDb(opts: { ticket?: { status: string; assigned_to: string } | null; evidence?: boolean }) {
  return {
    query: vi.fn(async (sql: string) => {
      if (sql.includes('FROM tickets WHERE id')) {
        return opts.ticket ? { rowCount: 1, rows: [opts.ticket] } : { rowCount: 0, rows: [] };
      }
      if (sql.includes('FROM ticket_documents')) {
        return { rowCount: opts.evidence ? 1 : 0, rows: [] };
      }
      return { rowCount: 1, rows: [{ id: 't1', status: 'x' }] };
    }),
  };
}

describe('changeStatusAsTechnician', () => {
  it('rechaza estados distintos de in_progress/resolved', async () => {
    const db = mockDb({ ticket: { status: 'pending', assigned_to: TECH } });
    await expect(changeStatusAsTechnician('t1', 'closed', TECH, db)).rejects.toBeInstanceOf(StatusChangeError);
    await expect(changeStatusAsTechnician('t1', 'cancelled', TECH, db)).rejects.toMatchObject({ statusCode: 403 });
  });

  it('rechaza tickets no asignados al técnico', async () => {
    const db = mockDb({ ticket: { status: 'pending', assigned_to: 'otro' } });
    await expect(changeStatusAsTechnician('t1', 'in_progress', TECH, db)).rejects.toMatchObject({ statusCode: 403 });
  });

  it('exige evidencia para resolver', async () => {
    const db = mockDb({ ticket: { status: 'in_progress', assigned_to: TECH }, evidence: false });
    await expect(changeStatusAsTechnician('t1', 'resolved', TECH, db)).rejects.toMatchObject({ statusCode: 422 });
  });

  it('permite resolver con evidencia y pasar a en progreso sin ella', async () => {
    const withEvidence = mockDb({ ticket: { status: 'in_progress', assigned_to: TECH }, evidence: true });
    await expect(changeStatusAsTechnician('t1', 'resolved', TECH, withEvidence)).resolves.toBeTruthy();
    const noEvidence = mockDb({ ticket: { status: 'pending', assigned_to: TECH }, evidence: false });
    await expect(changeStatusAsTechnician('t1', 'in_progress', TECH, noEvidence)).resolves.toBeTruthy();
  });

  it('no toca tickets cerrados/cancelados', async () => {
    const db = mockDb({ ticket: { status: 'closed', assigned_to: TECH }, evidence: true });
    await expect(changeStatusAsTechnician('t1', 'in_progress', TECH, db)).rejects.toMatchObject({ statusCode: 403 });
  });
});
