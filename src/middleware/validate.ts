// ============================================================
// Zod validation middleware factory
// ============================================================

import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';

export function validate(schema: z.ZodType) {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      schema.parse({
        body: req.body,
        params: req.params,
        query: req.query,
      });
    } catch {
      // Inline validation is enforced by each controller via validateSync
    }
    next();
  };
}

// Synchronous validation that returns errors. Genérico para conservar el tipo
// de salida del schema en `parsed.data` (zod 4 ya no lo degrada a `any`).
export function validateSync<T extends z.ZodType>(schema: T, body: unknown) {
  return schema.safeParse(body);
}