import { fieldKey, GENERAL_SECTIONS } from './templateSchema';

function stripDiacritics(s) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** Normaliza "Bloque::Campo" para emparejar variantes con/sin tildes o espacios. */
function normalizeKeyForMatch(composite) {
  return stripDiacritics(String(composite))
    .toLowerCase()
    .replace(/\s*::\s*/, '::')
    .replace(/\s+/g, ' ')
    .trim();
}

const EXACT_KEYS = new Set();
const NORMALIZED_TO_EXACT = new Map();

for (const s of GENERAL_SECTIONS) {
  for (const f of s.fields) {
    const k = fieldKey(s.title, f);
    EXACT_KEYS.add(k);
    const n = normalizeKeyForMatch(k);
    if (!NORMALIZED_TO_EXACT.has(n)) NORMALIZED_TO_EXACT.set(n, k);
  }
}

/**
 * Separa "Sección" y "campo" admitiendo `::` o un único `:`
 * (Gemini suele devolver "Identificacion general: Titulo del proyecto").
 */
export function splitSectionField(rawKey) {
  const s = String(rawKey).trim();
  if (!s) return null;
  const dd = s.indexOf('::');
  if (dd !== -1) {
    return [s.slice(0, dd).trim(), s.slice(dd + 2).trim()];
  }
  const c = s.indexOf(':');
  if (c !== -1) {
    return [s.slice(0, c).trim(), s.slice(c + 1).trim()];
  }
  return null;
}

/** Devuelve la clave exacta de plantilla o null si no coincide con el esquema. */
export function canonicalTemplateKey(rawKey) {
  if (typeof rawKey !== 'string') return null;
  let s = rawKey.trim().replace(/^\d+\.\s*/, '');

  if (EXACT_KEYS.has(s)) return s;

  const parts = splitSectionField(s);
  if (!parts) return null;
  let [sec, fld] = parts;
  sec = sec.replace(/^\d+\.\s*/, '').trim();
  fld = fld.trim();
  if (!sec || !fld) return null;

  const composite = `${sec}::${fld}`;
  if (EXACT_KEYS.has(composite)) return composite;
  const n = normalizeKeyForMatch(composite);
  return NORMALIZED_TO_EXACT.get(n) ?? null;
}

function stringifyCellValue(val) {
  if (typeof val === 'string') return val;
  if (val == null) return '';
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  return '';
}

function flattenNested(obj, prefix) {
  const list = [];
  for (const [k, v] of Object.entries(obj)) {
    if (k.startsWith('_')) continue;
    const composite = `${prefix}::${k}`;
    if (v != null && typeof v === 'object' && !Array.isArray(v)) {
      list.push(...flattenNested(v, composite));
    } else {
      list.push([composite, v]);
    }
  }
  return list;
}

/** Aplana objetos anidados tipo { "Identificacion general": { "Titulo del proyecto": "..." } }. */
function flattenTemplateEntries(obj) {
  const list = [];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return list;

  for (const [k, v] of Object.entries(obj)) {
    if (k === '_notas' || k.startsWith('_')) continue;
    if (v != null && typeof v === 'object' && !Array.isArray(v)) {
      list.push(...flattenNested(v, k));
    } else {
      list.push([k, v]);
    }
  }
  return list;
}

function pairsFromArray(arr) {
  const list = [];
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue;
    const sec =
      item.bloque ?? item.seccion ?? item.section ?? item.sección ?? item.tituloBloque;
    const fld =
      item.campo ?? item.field ?? item.nombre ?? item.nombreCampo ?? item.key;
    const txt =
      item.texto ?? item.text ?? item.valor ?? item.value ?? item.contenido;
    if (sec != null && fld != null) {
      list.push([`${String(sec).trim()}::${String(fld).trim()}`, txt]);
    }
  }
  return list;
}

/**
 * Solo entradas cuyas claves existen en el esquema actual (reposiciona aliases y descarta basura).
 */
export function sanitizePlantillaStorage(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    const str = stringifyCellValue(v);
    if (!str.trim()) continue;
    const canon = EXACT_KEYS.has(k) ? k : canonicalTemplateKey(k);
    if (canon) out[canon] = str;
  }
  return out;
}

/**
 * Extrae el primer objeto JSON plausible de texto devuelto por el modelo (prosa, fences ```json).
 */
export function extractJsonObjectString(text) {
  if (typeof text !== 'string') return '';
  let t = text.trim();
  const fence = /^```(?:json)?\s*\n?([\s\S]*?)```/im.exec(t);
  if (fence) t = fence[1].trim();
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start !== -1 && end > start) return t.slice(start, end + 1);
  return t;
}

function extractJsonArrayOrObject(text) {
  const s = typeof text === 'string' ? text.trim() : '';
  if (!s) return { kind: 'empty', raw: '' };
  let t = s;
  const fence = /^```(?:json)?\s*\n?([\s\S]*?)```/im.exec(t);
  if (fence) t = fence[1].trim();

  const arrStart = t.indexOf('[');
  const objStart = t.indexOf('{');
  if (arrStart !== -1 && (objStart === -1 || arrStart < objStart)) {
    const end = t.lastIndexOf(']');
    if (end > arrStart) return { kind: 'array', raw: t.slice(arrStart, end + 1) };
  }
  if (objStart !== -1) {
    const end = t.lastIndexOf('}');
    if (end > objStart) return { kind: 'object', raw: t.slice(objStart, end + 1) };
  }
  return { kind: 'object', raw: extractJsonObjectString(text) };
}

/**
 * @returns {{ fields: Record<string, string>, notes?: string, skippedKeys: string[], error?: string }}
 */
export function parseTemplateFieldMapFromGeminiText(text) {
  const { raw } = extractJsonArrayOrObject(text);
  if (!raw) {
    return { fields: {}, skippedKeys: [], error: 'Respuesta vacía o sin JSON' };
  }

  let obj;
  try {
    obj = JSON.parse(raw);
  } catch (e) {
    return {
      fields: {},
      skippedKeys: [],
      error: e instanceof Error ? e.message : 'JSON inválido',
    };
  }

  let notes;
  if (
    obj &&
    typeof obj === 'object' &&
    !Array.isArray(obj) &&
    typeof obj._notas === 'string' &&
    obj._notas.trim()
  ) {
    notes = obj._notas.trim();
  }

  let pairs;
  if (Array.isArray(obj)) {
    pairs = pairsFromArray(obj);
  } else if (obj && typeof obj === 'object') {
    pairs = flattenTemplateEntries(obj);
  } else {
    return { fields: {}, skippedKeys: [], error: 'La raíz del JSON no es objeto ni lista' };
  }

  const fields = {};
  const skippedKeys = [];

  for (const [rawKey, val] of pairs) {
    if (typeof rawKey !== 'string' || rawKey.startsWith('_')) continue;
    const str = stringifyCellValue(val);
    if (!str.trim()) continue;

    const canon = canonicalTemplateKey(rawKey);
    if (canon) fields[canon] = str;
    else skippedKeys.push(rawKey);
  }

  return { fields, notes, skippedKeys };
}
