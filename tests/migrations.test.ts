import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  applicationCredentials,
  verifySafeBaseline,
  applyPendingMigrations,
  MIGRATIONS,
  type MigrationClient,
} from '../src/scripts/migrate';

const ORIGINAL_ENV = { ...process.env };
afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

describe('applicationCredentials (defensa de secretos)', () => {
  it('rechaza el rol administrador postgres', () => {
    process.env.DB_USER = 'postgres';
    process.env.DB_PASSWORD = 'algo-real';
    expect(() => applicationCredentials()).toThrow(/restricted application role/);
  });

  it('rechaza una contraseña de ejemplo', () => {
    process.env.DB_USER = 'sgm_app';
    process.env.DB_PASSWORD = 'yourpassword';
    expect(() => applicationCredentials()).toThrow(/real application-role secret/);
  });

  it('acepta credenciales válidas', () => {
    process.env.DB_USER = 'sgm_app';
    process.env.DB_PASSWORD = 'un-secreto-real';
    expect(applicationCredentials()).toEqual({ role: 'sgm_app', password: 'un-secreto-real' });
  });
});

describe('verifySafeBaseline (no destruir una BD con datos)', () => {
  it('se niega a correr el bootstrap si existen tablas de dominio sin ledger', async () => {
    const client: MigrationClient = {
      query: vi.fn()
        // COUNT(*) del ledger -> 0
        .mockResolvedValueOnce({ rows: [{ count: 0 }], rowCount: 1 })
        // tablas de dominio existentes
        .mockResolvedValueOnce({ rows: [{ table_name: 'tickets' }], rowCount: 1 }),
    };
    await expect(verifySafeBaseline(client)).rejects.toThrow(/Refusing to run destructive bootstrap/);
  });

  it('permite continuar si el ledger ya tiene migraciones', async () => {
    const client: MigrationClient = {
      query: vi.fn().mockResolvedValueOnce({ rows: [{ count: 3 }], rowCount: 1 }),
    };
    await expect(verifySafeBaseline(client)).resolves.toBeUndefined();
  });

  it('permite el bootstrap en una base vacía', async () => {
    const client: MigrationClient = {
      query: vi.fn()
        .mockResolvedValueOnce({ rows: [{ count: 0 }], rowCount: 1 })
        .mockResolvedValueOnce({ rows: [], rowCount: 0 }),
    };
    await expect(verifySafeBaseline(client)).resolves.toBeUndefined();
  });
});

describe('applyPendingMigrations (idempotencia)', () => {
  it('omite las migraciones ya aplicadas y no reejecuta SQL', async () => {
    const query = vi.fn().mockImplementation((text: string) => {
      if (text.includes('SELECT version FROM schema_migrations')) {
        return Promise.resolve({ rows: MIGRATIONS.map((m) => ({ version: m.version })), rowCount: MIGRATIONS.length });
      }
      return Promise.resolve({ rows: [], rowCount: 0 });
    });
    await applyPendingMigrations({ query } as any);
    const inserts = query.mock.calls.filter((c) => String(c[0]).includes('INSERT INTO schema_migrations'));
    expect(inserts).toHaveLength(0);
  });

  it('aplica en transacción las migraciones pendientes', async () => {
    const query = vi.fn().mockImplementation((text: string) => {
      if (text.includes('SELECT version FROM schema_migrations')) {
        return Promise.resolve({ rows: [], rowCount: 0 });
      }
      return Promise.resolve({ rows: [], rowCount: 0 });
    });
    await applyPendingMigrations({ query } as any);
    const texts = query.mock.calls.map((c) => String(c[0]));
    expect(texts.filter((t) => t === 'BEGIN')).toHaveLength(MIGRATIONS.length);
    expect(texts.filter((t) => t === 'COMMIT')).toHaveLength(MIGRATIONS.length);
    expect(texts.filter((t) => t.includes('INSERT INTO schema_migrations'))).toHaveLength(MIGRATIONS.length);
  });
});
