/**
 * URL base del backend (sin barra final), p. ej. http://localhost:3000
 *
 * En desarrollo puedes dejarlo vacío en .env.local: las peticiones van a /api/...
 * y Vite las enruta al servidor (proxy → puerto 3000).
 *
 * La clave de Gemini NO va aquí: va en el archivo .env del servidor (GEMINI_API_KEY).
 */
export const API_BASE_URL = String(import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

/** Ruta POST donde el servidor recibe briefing + prompts (ajusta a tu server.js). */
export const API_BRIEFING_PATH = String(
  import.meta.env.VITE_API_BRIEFING_PATH ?? '/api/briefing'
);

/** En dev, Vite hace proxy de /api al servidor aunque VITE_API_BASE_URL esté vacío. */
export const canPostToApi = Boolean(API_BASE_URL) || Boolean(import.meta.env.DEV);

/** Ruta GET de comprobación (server.js). */
export const API_HEALTH_PATH = '/api/health';

/**
 * @param {string} path ruta que empieza por /, ej. /api/health
 * @returns {string} URL absoluta o relativa para fetch
 */
export function apiUrl(path) {
  const p = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${p}` : p;
}
