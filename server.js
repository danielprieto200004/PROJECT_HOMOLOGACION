/**
 * API SymbioTIC — Gemini vía POST /api/briefing
 *
 * GEMINI_API_KEY en .env y/o .env.local junto a este server.js (raíz del repo).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import { GoogleGenAI } from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnv = path.join(__dirname, '.env');
const rootEnvLocal = path.join(__dirname, '.env.local');

/** Lee KEY=valor; override=true siempre pisa process.env para esa clave en el archivo. */
function loadEnvFileSync(absPath, { override = false } = {}) {
  if (!fs.existsSync(absPath)) return false;
  let raw = fs.readFileSync(absPath, 'utf8');
  if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1);
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!key) continue;
    const shouldSet = override || process.env[key] === undefined;
    if (shouldSet) process.env[key] = val;
  }
  return true;
}

/** Vuelve a leer disco (OneDrive, editores sin reiniciar, otro proceso no aplica). */
function reloadEnvFromDisk() {
  dotenv.config({ path: rootEnv, override: true });
  dotenv.config({ path: rootEnvLocal, override: true });
  loadEnvFileSync(rootEnv, { override: true });
  loadEnvFileSync(rootEnvLocal, { override: true });
}

function getGeminiKey() {
  reloadEnvFromDisk();
  const k = process.env.GEMINI_API_KEY;
  return typeof k === 'string' ? k.trim() : '';
}

function fileLooksLikeGeminiLine(absPath) {
  if (!fs.existsSync(absPath)) return false;
  try {
    return /^\s*GEMINI_API_KEY\s*=\s*\S+/m.test(fs.readFileSync(absPath, 'utf8'));
  } catch {
    return false;
  }
}

// Arranque inicial
reloadEnvFromDisk();
const geminiOkStartup = Boolean(getGeminiKey());
console.log('[SymbioTIC] Entorno (inicio)', {
  carpetaServer: __dirname,
  existe_env: fs.existsSync(rootEnv),
  existe_env_local: fs.existsSync(rootEnvLocal),
  lineaGEMINI_en_archivo: {
    env: fileLooksLikeGeminiLine(rootEnv),
    envLocal: fileLooksLikeGeminiLine(rootEnvLocal),
  },
  GEMINI_API_KEY_ok: geminiOkStartup,
});

if (!geminiOkStartup) {
  console.error(`[SymbioTIC] Sin clave al arrancar. Revisa:\n  ${rootEnv}\n  ${rootEnvLocal}`);
}

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.use(cors({ origin: true }));
app.use(express.json({ limit: '3mb' }));

app.get('/api/health', (_req, res) => {
  const key = getGeminiKey();
  const hasKey = Boolean(key);
  res.json({
    ok: true,
    geminiConfigured: hasKey,
    serverRoot: __dirname,
    paths: { env: rootEnv, envLocal: rootEnvLocal },
    exists: {
      env: fs.existsSync(rootEnv),
      envLocal: fs.existsSync(rootEnvLocal),
    },
    fileHasGeminiLine: {
      env: fileLooksLikeGeminiLine(rootEnv),
      envLocal: fileLooksLikeGeminiLine(rootEnvLocal),
    },
    /** Si el archivo tiene GEMINI pero geminiConfigured es false, suele ser otro proceso en el puerto. */
    hint:
      !hasKey &&
      (fileLooksLikeGeminiLine(rootEnv) || fileLooksLikeGeminiLine(rootEnvLocal))
        ? 'Los archivos tienen GEMINI_API_KEY pero el proceso no la ve. Cierra otros `node server.js`, libera el puerto 3000 y reinicia dev:all.'
        : undefined,
  });
});

app.post('/api/briefing', async (req, res) => {
  const apiKey = getGeminiKey();
  if (!apiKey) {
    return res.status(503).json({
      ok: false,
      error:
        'GEMINI_API_KEY vacía tras releer .env / .env.local. Confirma que la línea es GEMINI_API_KEY=clave (sin espacios) junto a server.js.',
      paths: { env: rootEnv, envLocal: rootEnvLocal },
      fileHasGeminiLine: {
        env: fileLooksLikeGeminiLine(rootEnv),
        envLocal: fileLooksLikeGeminiLine(rootEnvLocal),
      },
    });
  }

  const body = req.body || {};
  const system = body.prompts?.system;
  const user = body.prompts?.user;
  if (typeof system !== 'string' || typeof user !== 'string') {
    return res.status(400).json({
      ok: false,
      error: 'Se espera JSON con prompts.system y prompts.user (como envía el front).',
    });
  }

  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.0-flash';

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model,
      contents:
        `Sigues las instrucciones del sistema con rigor.\n\n` +
        `[INSTRUCCIONES DE SISTEMA]\n${system}\n\n` +
        `[SOLICITUD]\n${user}`,
    });

    const text =
      typeof response.text === 'string'
        ? response.text
        : response.text != null && typeof response.text === 'function'
          ? response.text()
          : response.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') ?? '';

    return res.json({
      ok: true,
      model,
      text,
      briefingEcho: body.briefing ?? null,
    });
  } catch (e) {
    console.error('[SymbioTIC API]', e);
    return res.status(500).json({
      ok: false,
      error: e instanceof Error ? e.message : String(e),
    });
  }
});

const server = app
  .listen(PORT, () => {
    console.log(`SymbioTIC API http://localhost:${PORT}`);
    console.log('  GET  /api/health');
    console.log('  POST /api/briefing');
  })
  .on('error', (err) => {
    if (err?.code === 'EADDRINUSE') {
      console.error(
        `[SymbioTIC] Puerto ${PORT} en uso. Cierra el otro proceso (p. ej. node en ese puerto) o añade en .env:\n` +
          `  PORT=3001\n` +
          `El proxy de Vite ya lee PORT desde .env / .env.local (misma carpeta que server.js).`
      );
    } else {
      console.error('[SymbioTIC] listen error', err);
    }
    process.exit(1);
  });
