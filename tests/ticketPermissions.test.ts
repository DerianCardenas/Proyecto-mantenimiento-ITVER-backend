import { describe, it, expect, vi } from 'vitest';

vi.mock('../src/config/database', () => ({
  withServiceClient: vi.fn(async (fn: any) => fn({ query: async () => ({ rows: [{ allowed: globalThis.__allowed }] }) })),
}));

import { requireTicketPermission } from '../src/middleware/ticketPermissions';

async function run(role: string, allowed: boolean) {
  (globalThis as any).__allowed = allowed;
  const next = vi.fn();
  await requireTicketPermission('create')({ user: { id: 'u', role } } as any, {} as any, next);
  return next.mock.calls[0][0];
}

describe('requireTicketPermission', () => {
  it('admin siempre pasa', async () => { expect(await run('admin', false)).toBeUndefined(); });
  it('técnico con permiso pasa', async () => { expect(await run('technician', true)).toBeUndefined(); });
  it('técnico sin permiso recibe 403', async () => { expect(await run('technician', false)).toMatchObject({ statusCode: 403 }); });
  it('otros roles reciben 403', async () => { expect(await run('receptionist', true)).toMatchObject({ statusCode: 403 }); });
});
