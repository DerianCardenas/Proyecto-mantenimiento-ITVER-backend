import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EventEmitter } from 'node:events';

// Mock del pool: capturamos las queries del cliente RLS sin tocar PostgreSQL.
// vi.hoisted asegura que estos objetos existan antes del vi.mock (que se iza).
const { client, pool } = vi.hoisted(() => {
  const client = { query: vi.fn(), release: vi.fn() };
  const pool = { connect: vi.fn() };
  return { client, pool };
});
vi.mock('../src/config/database', () => ({ pool, default: pool }));

import { dbContext, getDb } from '../src/middleware/dbContext';

function makeRes() {
  const res = new EventEmitter() as any;
  res.statusCode = 200;
  return res;
}

beforeEach(() => {
  client.query.mockReset().mockResolvedValue({ rows: [], rowCount: 0 });
  client.release.mockReset();
  pool.connect.mockReset().mockResolvedValue(client);
});

describe('dbContext (RLS por petición)', () => {
  it('abre transacción y fija set_config con el id y rol del usuario', async () => {
    const req: any = { user: { id: 'u1', role: 'technician' } };
    const res = makeRes();
    const next = vi.fn();

    await dbContext(req, res, next);

    const calls = client.query.mock.calls.map((c) => c[0]);
    expect(calls).toContain('BEGIN');
    const idCall = client.query.mock.calls.find((c) => String(c[0]).includes('app.current_user_id'));
    const roleCall = client.query.mock.calls.find((c) => String(c[0]).includes('app.current_user_role'));
    expect(idCall?.[1]).toEqual(['u1']);
    expect(roleCall?.[1]).toEqual(['technician']);
    expect(req.dbClient).toBe(client);
    expect(next).toHaveBeenCalledWith();
  });

  it('usa el UUID nulo y rol guest cuando no hay usuario autenticado', async () => {
    const req: any = {};
    await dbContext(req, makeRes(), vi.fn());
    const idCall = client.query.mock.calls.find((c) => String(c[0]).includes('app.current_user_id'));
    const roleCall = client.query.mock.calls.find((c) => String(c[0]).includes('app.current_user_role'));
    expect(idCall?.[1]).toEqual(['00000000-0000-0000-0000-000000000000']);
    expect(roleCall?.[1]).toEqual(['guest']);
  });

  it('hace COMMIT y libera el cliente al finalizar con status < 500', async () => {
    const req: any = { user: { id: 'u1', role: 'admin' } };
    const res = makeRes();
    await dbContext(req, res, vi.fn());
    res.statusCode = 200;
    res.emit('finish');
    await new Promise((r) => setImmediate(r));
    expect(client.query).toHaveBeenCalledWith('COMMIT');
    expect(client.release).toHaveBeenCalled();
  });

  it('hace ROLLBACK cuando el status es >= 500', async () => {
    const req: any = { user: { id: 'u1', role: 'admin' } };
    const res = makeRes();
    await dbContext(req, res, vi.fn());
    res.statusCode = 500;
    res.emit('finish');
    await new Promise((r) => setImmediate(r));
    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
  });

  it('getDb devuelve el cliente de la petición o el pool por defecto', () => {
    expect(getDb({ dbClient: client } as any)).toBe(client);
    expect(getDb({} as any)).toBe(pool);
  });
});
