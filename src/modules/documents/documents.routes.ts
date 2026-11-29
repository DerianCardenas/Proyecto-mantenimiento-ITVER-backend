// ============================================================
// Documents Routes - Express Router
// Mounted at /api/documents in app.ts (already has authMiddleware)
// ============================================================

import { Router, Request, Response, NextFunction } from 'express';
import multer, { MulterError } from 'multer';
import * as documentController from './documents.controller';
import { authMiddleware } from '../../middleware/authMiddleware';
import { errorResponse } from '../../utils/response';

const router = Router();

// Límite real de 10 MB alineado con la validación del frontend.
export const MAX_FILE_SIZE = 10 * 1024 * 1024;

// Tipos permitidos (coinciden con el accept del frontend: .pdf,.jpg,.png,.doc,.docx)
export const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

export function isAllowedMimeType(mimeType: string): boolean {
  return ALLOWED_MIME_TYPES.has(mimeType);
}

// Multer 2.x: memoria + límite estricto de tamaño y un solo archivo.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (isAllowedMimeType(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new MulterError('LIMIT_UNEXPECTED_FILE', file.fieldname));
    }
  },
});

// Traduce los errores de Multer a respuestas HTTP claras en vez de un 500 genérico.
function handleUpload(req: Request, res: Response, next: NextFunction): void {
  upload.single('file')(req, res, (err: unknown) => {
    if (err instanceof MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        errorResponse(res, 'El archivo no puede superar los 10 MB', 413);
        return;
      }
      if (err.code === 'LIMIT_UNEXPECTED_FILE') {
        errorResponse(res, 'Tipo de archivo no permitido. Usa PDF, JPG, PNG o DOC/DOCX', 400);
        return;
      }
      errorResponse(res, 'Error al procesar el archivo', 400);
      return;
    }
    if (err) {
      next(err);
      return;
    }
    next();
  });
}

// All routes under /api/documents already have authMiddleware from app.ts
// Static routes MUST be declared before dynamic routes (:ticketId, :id)
router.get('/download/:fileKey', authMiddleware, documentController.download);
router.post('/:ticketId', authMiddleware, handleUpload, documentController.upload);
router.get('/:ticketId', authMiddleware, documentController.listByTicket);
router.delete('/:id', authMiddleware, documentController.remove);

export default router;
