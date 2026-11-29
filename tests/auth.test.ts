import { describe, it, expect, vi } from 'vitest';
import { generateToken, verifyToken } from '../src/config/auth';
import { authMiddleware, requireRole } from '../src/middleware/authMiddleware';
import { hashPassword, comparePassword, changePassword, getUserById } from '../src/modules/auth/auth.service';
import { AppError } from '../src/middleware/errorHandler';

describe('JWT (config/auth)', () => {
  it('firma y verifica un token de ida y vuelta', () => {
    const token = generateToken({ id: 'u1', role: 'admin', email: 'a@itver.mx' });
    const decoded = verifyToken(token);
    expect(decoded).toMatchObject({ id: 'u1', role: 'admin', email: 'a@itver.mx' });
  });

  it('devuelve null ante un token inválido', () => {
    expect(verifyToken('no.es.un.token')).toBeNull();
  });
});

describe('Password hashing (bcrypt)', () => {
  it('hashea y compara correctamente', async () => {
    const hash = await hashPassword('secret123');
    expect(hash).not.toBe('secret123');
    expect(await comparePassword('secret123', hash)).toBe(true);
    expect(await comparePassword('otra', hash)).toBe(false);
  });
});

function fakeRes() {
  return {} as any;
}

describe('authMiddleware', () => {
  it('rechaza cuando falta el header Authorization', () => {
    const next = vi.fn();
    authMiddleware({ headers: {} } as any, fakeRes(), next);
    expect(next).toHaveBeenCalledWith(expect.any(AppError));
    expect(next.mock.calls[0][0].statusCode).toBe(401);
  });

  it('rechaza un token inválido', () => {
    const next = vi.fn();
    authMiddleware({ headers: { authorization: 'Bearer malo' } } as any, fakeRes(), next);
    expect(next.mock.calls[0][0].statusCode).toBe(401);
  });

  it('adjunta req.user con un token válido', () => {
    const token = generateToken({ id: 'u1', role: 'technician', email: 't@itver.mx' });
    const req: any = { headers: { authorization: `Bearer ${token}` } };
    const next = vi.fn();
    authMiddleware(req, fakeRes(), next);
    expect(next).toHaveBeenCalledWith();
    expect(req.user).toMatchObject({ id: 'u1', role: 'technician' });
  });
});

describe('requireRole', () => {
  it('permite el rol correcto y bloquea el resto', () => {
    const okNext = vi.fn();
    requireRole('admin')({ user: { role: 'admin' } } as any, fakeRes(), okNext);
    expect(okNext).toHaveBeenCalledWith();

    const denyNext = vi.fn();
    requireRole('admin')({ user: { role: 'technician' } } as any, fakeRes(), denyNext);
    expect(denyNext.mock.calls[0][0].statusCode).toBe(403);
  });
});

describe('auth.service con cliente de BD inyectado', () => {
  it('changePassword limpia must_change_password y oculta el hash', async () => {
    const row = {
      id: 'u1', username: 'tec', email: 't@itver.mx', role: 'technician',
      full_name: 'Tec', is_active: true, must_change_password: false,
      created_at: new Date('2026-01-01T00:00:00Z'), password_hash: 'HASH',
    };
    const db = { query: vi.fn().mockResolvedValue({ rows: [row], rowCount: 1 }) };
    const user = await changePassword('u1', 'nuevaClave8', db as any);
    expect(user?.mustChangePassword).toBe(false);
    expect((user as any).passwordHash).toBeUndefined();
    // el SQL debe condicionar a is_active = true
    expect(db.query.mock.calls[0][0]).toMatch(/is_active = true/);
  });

  it('getUserById devuelve null cuando no existe', async () => {
    const db = { query: vi.fn().mockResolvedValue({ rows: [], rowCount: 0 }) };
    expect(await getUserById('x', db as any)).toBeNull();
  });
});
