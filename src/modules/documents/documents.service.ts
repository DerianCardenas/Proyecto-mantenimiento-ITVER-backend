// ============================================================
// Documents Service - Upload, retrieve, and delete documents
// Uses Backblaze B2 S3 client for file storage
// Stores metadata in PostgreSQL, files in S3-compatible storage
// ============================================================

import { pool } from '../../config/database';
import { s3Client, s3Bucket, generateFileKey, getPresignedUrl } from '../../config/s3';
import { snakeToCamel, snakeToCamelArray } from '../../utils/snakeCase';
import { PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { TicketDocument } from '../../types';

type DB = any;

export async function uploadDocument(
  ticketId: string,
  file: Express.Multer.File,
  userId: string,
  db: DB = pool
): Promise<TicketDocument> {
  const fileKey = generateFileKey(file.originalname, ticketId);

  // Upload file to S3 (Backblaze B2)
  const uploadParams = {
    Bucket: s3Bucket,
    Key: fileKey,
    Body: file.buffer,
    ContentType: file.mimetype,
  };

  await s3Client.send(new PutObjectCommand(uploadParams));

  // Store metadata in database
  const result = await db.query(
    `INSERT INTO ticket_documents (ticket_id, file_key, original_name, mime_type, file_size, uploaded_by, uploaded_at)
     VALUES ($1, $2, $3, $4, $5, $6, NOW()) RETURNING *`,
    [ticketId, fileKey, file.originalname, file.mimetype || null, file.size || null, userId]
  );

  return snakeToCamel(result.rows[0]) as unknown as TicketDocument;
}

export async function getDocumentsByTicket(ticketId: string, db: DB = pool): Promise<TicketDocument[]> {
  const result = await db.query(
    `SELECT * FROM ticket_documents WHERE ticket_id = $1 ORDER BY uploaded_at DESC`,
    [ticketId]
  );

  const docs = snakeToCamelArray(result.rows) as unknown as (TicketDocument & { fileKey?: string; originalName?: string; previewUrl?: string })[];
  await Promise.all(
    docs.map(async (doc) => {
      if (!doc.fileKey) return;
      try {
        doc.previewUrl = await getPresignedUrl(doc.fileKey, {
          disposition: 'inline',
          filename: doc.originalName,
        });
      } catch {
        // Si no hay credenciales S3 válidas en entornos de prueba, no romper el listado.
      }
    })
  );

  return docs;
}

export async function getDocument(fileKey: string, db: DB = pool): Promise<{ document: TicketDocument; downloadUrl: string; previewUrl: string } | null> {
  const result = await db.query(
    `SELECT * FROM ticket_documents WHERE file_key = $1`,
    [fileKey]
  );

  if (result.rowCount === 0) return null;

  const document = snakeToCamel(result.rows[0]) as unknown as TicketDocument & { originalName?: string };
  const [downloadUrl, previewUrl] = await Promise.all([
    getPresignedUrl(fileKey, { disposition: 'attachment', filename: document.originalName }),
    getPresignedUrl(fileKey, { disposition: 'inline', filename: document.originalName }),
  ]);

  return { document, downloadUrl, previewUrl };
}

export const EVIDENCE_MAX_FILES = 5;
export const EVIDENCE_MAX_SIZE = 5 * 1024 * 1024;
export const EVIDENCE_MIME_TYPES = ['image/jpeg', 'image/png'];

// Evidencia del técnico: solo fotos JPG/PNG, máx. 5 MB c/u y 5 por ticket.
export async function checkTechnicianEvidence(
  ticketId: string,
  userId: string,
  file: { mimetype: string; size: number },
  db: DB = pool
): Promise<{ status: number; message: string } | null> {
  if (!EVIDENCE_MIME_TYPES.includes(file.mimetype)) {
    return { status: 400, message: 'La evidencia debe ser una foto JPG o PNG' };
  }
  if (file.size > EVIDENCE_MAX_SIZE) {
    return { status: 413, message: 'Cada foto de evidencia no puede superar los 5 MB' };
  }
  const r = await db.query(
    'SELECT COUNT(*)::int AS n FROM ticket_documents WHERE ticket_id = $1 AND uploaded_by = $2',
    [ticketId, userId]
  );
  if ((r.rows[0]?.n ?? 0) >= EVIDENCE_MAX_FILES) {
    return { status: 422, message: 'Solo puedes subir hasta 5 fotos de evidencia por ticket' };
  }
  return null;
}

// Un técnico solo borra sus propios documentos:
// - libremente mientras el ticket siga en pending / in_progress,
// - en resolved solo si le quedará al menos otra evidencia propia (para poder corregir/reemplazar).
export async function technicianCanDelete(id: string, userId: string, db: DB = pool): Promise<boolean> {
  const r = await db.query(
    `SELECT t.status,
            (SELECT COUNT(*)::int FROM ticket_documents d2 WHERE d2.ticket_id = d.ticket_id AND d2.uploaded_by = $2) AS own_count
     FROM ticket_documents d
     JOIN tickets t ON t.id = d.ticket_id
     WHERE d.id = $1 AND d.uploaded_by = $2 AND t.status IN ('pending', 'in_progress', 'resolved')`,
    [id, userId]
  );
  if ((r.rowCount ?? 0) === 0) return false;
  const row = r.rows[0];
  if (row?.status === 'resolved') {
    return (row?.own_count ?? 0) > 1;
  }
  return true;
}

export async function deleteDocument(id: string, db: DB = pool): Promise<boolean> {
  const docResult = await db.query('SELECT file_key FROM ticket_documents WHERE id = $1', [id]);

  if (docResult.rowCount === 0) return false;

  const fileKey = docResult.rows[0].file_key;

  // Delete from S3
  await s3Client.send(new DeleteObjectCommand({
    Bucket: s3Bucket,
    Key: fileKey,
  }));

  // Delete from DB (cascade handles this if FK is set up, but we do it explicitly)
  await db.query('DELETE FROM ticket_documents WHERE id = $1', [id]);

  return true;
}
