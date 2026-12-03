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

// Límite sencillo en memoria: 5 registros por hora por IP.
const signupHits = new Map<string, { count: number; reset: number }>();
function signupLimiter(req: Request, res: Response, next: NextFunction) {
  const now = Date.now();
  const key = req.ip || 'unknown';
  const hit = signupHits.get(key);
  if (!hit || hit.reset < now) {
    signupHits.set(key, { count: 1, reset: now + 3600_000 });
    return next();
  }
  if (hit.count >= 5) {
    return errorResponse(res, 'Demasiados registros desde esta red. Inténtalo más tarde.', 429);
  }
  hit.count += 1;
  next();
}

router.post('/register', authMiddleware, requireRole('admin'), dbContext, authController.register);
router.post('/signup', signupLimiter, authController.signup);
router.post('/login', authController.login);
router.post('/change-password', authMiddleware, dbContext, authController.changePassword);
router.get('/me', authMiddleware, dbContext, authController.getMe);
router.get('/', authMiddleware, requireRole('admin'), dbContext, authController.listUsers);
router.put('/:id', authMiddleware, dbContext, authController.updateUser);

export default router;
