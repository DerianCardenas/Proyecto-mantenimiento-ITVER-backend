// ============================================================
// Permisos de tickets para técnicos (los concede el admin).
// Se consultan en BD en cada petición para que un cambio de
// permisos surta efecto sin esperar a que expire el token.
// ============================================================

import { Request, Response, NextFunction } from 'express';
import { withServiceClient } from '../config/database';
import { AppError } from './errorHandler';

export function requireTicketPermission(permission: 'create' | 'edit') {
  const column = permission === 'create' ? 'can_create_tickets' : 'can_edit_tickets';
  return async (req: Request, _res: Response, next: NextFunction) => {
    const user = (req as any).user as { id: string; role: string } | undefined;
    if (!user) return next(new AppError(401, 'Token de autenticación requerido'));
    if (user.role === 'admin') return next();
    if (user.role !== 'technician') return next(new AppError(403, 'No tiene permisos para realizar esta acción'));

    try {
      const result = await withServiceClient((client) =>
        client.query(`SELECT ${column} AS allowed FROM users WHERE id = $1 AND is_active = true`, [user.id])
      );
      if (!result.rows[0]?.allowed) {
        return next(new AppError(403, permission === 'create'
          ? 'No tienes permiso para crear tickets'
          : 'No tienes permiso para editar tickets'));
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}
