// ============================================================
// Auth Routes - Express Router
// Mounted at /api/auth in app.ts
// register and login do NOT require authMiddleware
// /me and / DO require authMiddleware
// ============================================================

import { Router, Request, Response, NextFunction } from 'express';
import { errorResponse } from '../../utils/response';
import { authMiddleware, requireRole } from '../../middleware/authMiddleware';
import { dbContext } from '../../middleware/dbContext';
import * as authController from './auth.controller';

const router = Router();

// Límite sencillo en memoria por IP.
function createIpLimiter(maxHits: number, windowMs: number, message: string) {
  const hits = new Map<string, { count: number; reset: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = req.ip || 'unknown';
    const hit = hits.get(key);
    if (!hit || hit.reset < now) {
      hits.set(key, { count: 1, reset: now + windowMs });
      return next();
    }
    if (hit.count >= maxHits) {
      return errorResponse(res, message, 429);
    }
    hit.count += 1;
    next();
  };
}

const signupLimiter = createIpLimiter(5, 3600_000, 'Demasiados registros desde esta red. Inténtalo más tarde.');
const forgotLimiter = createIpLimiter(5, 15 * 60_000, 'Demasiadas solicitudes de recuperación. Espera unos minutos.');
const resetLimiter = createIpLimiter(10, 15 * 60_000, 'Demasiados intentos de restablecimiento. Espera unos minutos.');

router.post('/register', authMiddleware, requireRole('admin'), dbContext, authController.register);
router.post('/signup', signupLimiter, authController.signup);
router.post('/login', authController.login);
router.post('/forgot-password', forgotLimiter, authController.forgotPassword);
router.post('/reset-password', resetLimiter, authController.resetPassword);
router.post('/change-password', authMiddleware, dbContext, authController.changePassword);
router.get('/me', authMiddleware, dbContext, authController.getMe);
router.get('/', authMiddleware, requireRole('admin'), dbContext, authController.listUsers);
router.put('/:id', authMiddleware, dbContext, authController.updateUser);

export default router;
