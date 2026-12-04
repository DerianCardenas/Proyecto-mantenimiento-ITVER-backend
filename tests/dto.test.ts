import { describe, it, expect } from 'vitest';
import { RegisterUserDto, LoginUserDto, ChangePasswordDto, ForgotPasswordDto, ResetPasswordDto } from '../src/modules/auth/auth.dto';
import { CreateTicketDto, TicketQueryDto } from '../src/modules/tickets/tickets.dto';
import { CreateTechnicianDto, UpdateTechnicianDto } from '../src/modules/technicians/technicians.dto';

// Estos tests fijan el comportamiento de validación tras migrar a Zod 4.
describe('Auth DTOs (zod 4)', () => {
  it('acepta un registro válido', () => {
    const r = RegisterUserDto.safeParse({
      username: 'admin', email: 'a@itver.mx', password: 'secret1', fullName: 'Admin', role: 'admin',
    });
    expect(r.success).toBe(true);
  });

  it('rechaza un rol inválido con el mensaje personalizado', () => {
    const r = RegisterUserDto.safeParse({
      username: 'admin', email: 'a@itver.mx', password: 'secret1', fullName: 'Admin', role: 'root',
    });
    expect(r.success).toBe(false);
    if (!r.success) {
      const msgs = r.error.issues.map((i) => i.message);
      expect(msgs).toContain('Rol inválido');
    }
  });

  it('rechaza email inválido en login y normaliza espacios/mayúsculas', () => {
    expect(LoginUserDto.safeParse({ email: 'no-es-email', password: 'x' }).success).toBe(false);
    const ok = LoginUserDto.safeParse({ email: '  Admin@ITVER.edu.mx ', password: 'x' });
    expect(ok.success).toBe(true);
    if (ok.success) expect(ok.data.email).toBe('admin@itver.edu.mx');
  });

  it('valida recuperación y restablecimiento de contraseña', () => {
    expect(ForgotPasswordDto.safeParse({ email: '  Tec@itver.edu.mx ' }).success).toBe(true);
    expect(ResetPasswordDto.safeParse({ token: 'corto', password: 'password123' }).success).toBe(false);
    expect(ResetPasswordDto.safeParse({ token: 'a'.repeat(32), password: 'password123' }).success).toBe(true);
  });

  it('exige mínimo 8 caracteres al cambiar contraseña', () => {
    expect(ChangePasswordDto.safeParse({ password: 'corta' }).success).toBe(false);
    expect(ChangePasswordDto.safeParse({ password: 'bastanteLarga' }).success).toBe(true);
  });
});

describe('Ticket DTOs (zod 4)', () => {
  it('aplica priority=medium por defecto', () => {
    const r = CreateTicketDto.safeParse({ title: 'Fuga', description: 'Hay una fuga en el baño' });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.priority).toBe('medium');
  });

  it('rechaza una fecha con formato inválido', () => {
    const r = CreateTicketDto.safeParse({ title: 'Fuga', description: 'Hay una fuga en el baño', attentionDate: '02-01-2026' });
    expect(r.success).toBe(false);
  });

  it('coacciona y acota page/limit en la query', () => {
    const r = TicketQueryDto.safeParse({ page: '2', limit: '25' });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.page).toBe(2);
      expect(r.data.limit).toBe(25);
    }
    expect(TicketQueryDto.safeParse({ limit: '500' }).success).toBe(false);
  });
});

describe('Technician DTOs (zod 4)', () => {
  it('recorta y valida el nombre y correo', () => {
    const r = CreateTechnicianDto.safeParse({ fullName: '  Juan Pérez  ', email: ' j@itver.mx ', password: 'secret12' });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.fullName).toBe('Juan Pérez');
  });

  it('exige al menos un campo al actualizar', () => {
    expect(UpdateTechnicianDto.safeParse({}).success).toBe(false);
    expect(UpdateTechnicianDto.safeParse({ isActive: false }).success).toBe(true);
  });
});
