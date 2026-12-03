// ============================================================
// Tickets Import Service - Extrae datos de un PDF "Solicitud de
// Mantenimiento Correctivo" (formato ITVER) y arma una sugerencia
// de ticket. NO persiste: solo lee el PDF y devuelve campos.
// El técnico se vincula después (no viene en el formato).
// ============================================================

import { TicketPriority } from '../../types';

// pdfjs-dist 6.x es ESM puro. Como este backend compila a CommonJS, usamos un
// import dinámico real (no transpilado a require) para cargar el build legacy.
// El `new Function` evita que tsc degrade el import() a require() y rompa el ESM.
const dynamicImport = new Function('specifier', 'return import(specifier)') as (
  specifier: string
) => Promise<any>;

let pdfjsLibPromise: Promise<any> | null = null;
function loadPdfjs(): Promise<any> {
  if (!pdfjsLibPromise) {
    pdfjsLibPromise = dynamicImport('pdfjs-dist/legacy/build/pdf.mjs');
  }
  return pdfjsLibPromise;
}

async function extractText(buffer: Buffer): Promise<string> {
  const pdfjsLib = await loadPdfjs();
  const data = new Uint8Array(buffer);
  const loadingTask = pdfjsLib.getDocument({ data, isEvalSupported: false, useSystemFonts: true });
  const doc = await loadingTask.promise;

  let fullText = '';
  for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
    const page = await doc.getPage(pageNum);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item: any) => (typeof item.str === 'string' ? item.str + (item.hasEOL ? '\n' : ' ') : ''))
      .join('');
    fullText += pageText + '\n';
  }

  // pdfjs 6.x: destroy() vive en el loadingTask, no en el documento.
  await loadingTask.destroy();
  return fullText;
}

export interface ParsedSolicitud {
  folio: string | null;
  area: string | null;
  solicitante: string | null;
  fecha: string | null;
  categoria: string | null;
  descripcion: string | null;
  fechaIso: string | null;
  edificio: string | null; // letra de edificio del plano (A–Y), inferida de la descripción
  aula: string | null;
}

export interface ImportTicketSuggestion {
  title: string;
  description: string;
  observations: string;
  priority: TicketPriority;
  parsed: ParsedSolicitud;
}

function cleanup(value: string | null | undefined): string | null {
  if (!value) return null;
  const v = value.replace(/\s+/g, ' ').trim();
  return v.length ? v : null;
}

function matchField(text: string, label: RegExp): string | null {
  const m = text.match(label);
  return m ? cleanup(m[1]) : null;
}

const CATEGORIAS = ['Recursos Materiales y Servicios', 'Mantenimiento de Equipo', 'Centro de Cómputo'];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Detecta cuál casilla de categoría quedó marcada con "X" (best-effort:
// el layout tabular del PDF no siempre conserva la posición exacta).
function detectCategoria(text: string): string | null {
  for (const categoria of CATEGORIAS) {
    const re = new RegExp(escapeRegExp(categoria) + '\\s+X\\b', 'i');
    if (re.test(text)) return categoria;
  }
  return null;
}

const MESES: Record<string, number> = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7,
  agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
};

// "01 de Junio de 2026" -> "2026-06-01"
export function parseFechaEs(value: string | null): string | null {
  if (!value) return null;
  const m = value.match(/(\d{1,2})\s+de\s+([a-záéíóú]+)\s+de\s+(\d{4})/i);
  if (!m) return null;
  const month = MESES[m[2].toLowerCase().normalize('NFC')];
  if (!month) return null;
  return `${m[3]}-${String(month).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

// "clima del E104" / "edificio K, salón 12" -> edificio K/E, aula 104
export function detectLocation(text: string | null): { edificio: string | null; aula: string | null } {
  if (!text) return { edificio: null, aula: null };
  const code = text.match(/\b([A-HJ-Y])[\s-]?(\d{2,3})\b/);
  if (code) return { edificio: code[1].toUpperCase(), aula: code[2] };
  const named = text.match(/\bedificio\s+([A-HJ-Y])\b/i);
  return { edificio: named ? named[1].toUpperCase() : null, aula: null };
}

function parseFields(text: string): ParsedSolicitud {
  const descripcionMatch = text.match(
    /Descripci[oó]n\s+del\s+servicio[^:\n]*:\s*([\s\S]*?)(?:C\.?\s*c\.?\s*p\.?|$)/i
  );

  const descripcion = descripcionMatch ? cleanup(descripcionMatch[1]) : null;
  const fecha = matchField(text, /Fecha\s+de\s+Elaboraci[oó]n\s*:\s*([^\n]+)/i);
  const { edificio, aula } = detectLocation(descripcion);

  return {
    folio: matchField(text, /Folio\s*:\s*([^\n]+)/i),
    area: matchField(text, /[ÁA]rea\s+Solicitante\s*:\s*([^\n]+)/i),
    solicitante: matchField(text, /Nombre\s+y\s+Firma\s+Solicitante\s*:\s*([^\n]+)/i),
    fecha,
    fechaIso: parseFechaEs(fecha),
    edificio,
    aula,
    categoria: detectCategoria(text),
    descripcion,
  };
}

function buildTitle(parsed: ParsedSolicitud): string {
  const parts: string[] = [];
  if (parsed.folio) parts.push(`Solicitud ${parsed.folio}`);
  if (parsed.categoria) parts.push(parsed.categoria);
  else if (parsed.area) parts.push(parsed.area);

  const title = parts.join(' — ').trim();
  if (title.length >= 3) return title.slice(0, 200);
  return 'Solicitud de mantenimiento correctivo';
}

// Los datos de la solicitud ahora viven en columnas propias (migración 005);
// las observaciones quedan libres para el técnico.
function buildObservations(_parsed: ParsedSolicitud): string {
  return '';
}

export async function parseSolicitudPdf(buffer: Buffer): Promise<ImportTicketSuggestion> {
  const text = await extractText(buffer);
  const parsed = parseFields(text);

  return {
    title: buildTitle(parsed),
    description: parsed.descripcion ?? '',
    observations: buildObservations(parsed),
    priority: 'medium',
    parsed,
  };
}
