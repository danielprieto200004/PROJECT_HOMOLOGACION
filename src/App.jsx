import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from 'react-router-dom';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { buildSymbioticApiBody } from './aiPrompt';
import {
  parseTemplateFieldMapFromGeminiText,
  sanitizePlantillaStorage,
} from './parseAiTemplateJson';
import { BRIEFING_EXAMPLES } from './briefingExamples';
import {
  API_BASE_URL,
  API_BRIEFING_PATH,
  API_HEALTH_PATH,
  apiUrl,
  canPostToApi,
} from './config';
import {
  BRIEFING_CONVO_ID_KEY,
  BRIEFING_CONVO_NOMBRE_KEY,
  PLANTILLA_STORAGE_KEY,
} from './storageKeys';
import { fieldKey, GENERAL_SECTIONS } from './templateSchema';

const CONVOCATORIAS = [
  {
    id: 'minciencias',
    nombre: 'MinCiencias (Col.)',
    hint: 'CTI, doctorados nacionales, apoyos a grupos y misiones de concurrencia.',
  },
  {
    id: 'mga',
    nombre: 'MGA / fondos territoriales',
    hint: 'Proyectos con enfoque regional, PDET, cofinanciación y articulación institucional.',
  },
  {
    id: 'erasmus',
    nombre: 'Erasmus+ (KA2 / capacidad)',
    hint: 'Alianzas, intercambio de buenas prácticas, impacto en E+254.',
  },
  {
    id: 'bid',
    nombre: 'BID / banca multilateral',
    hint: 'Objetivos de desarrollo, marco de resultados, ejecución y contrapartidas.',
  },
  {
    id: 'heu',
    nombre: 'Horizonte Europa (HEU)',
    hint: 'Excellence, Impact, implementación; consorcios y WP al estilo europeo.',
  },
  {
    id: 'zopp',
    nombre: 'ZOPP / cooperación',
    hint: 'Cadena de resultados, indicadores y narrativa de cooperación al desarrollo.',
  },
  {
    id: 'marco-logico',
    nombre: 'Marco lógico (ONU / cooperación)',
    hint: 'Matriz resultados → productos → actividades; supuestos y riesgos explícitos.',
  },
  {
    id: 'otra',
    nombre: 'Otra / aún no definida',
    hint: 'Usa la plantilla general; luego afinaremos al formato exacto del anexo.',
  },
];

const ETAPAS = [
  { id: 'idea', label: 'Idea o diagnóstico inicial' },
  { id: 'prepropuesta', label: 'Prepropuesta / concept note' },
  { id: 'borrador', label: 'Borrador de formulario completo' },
  { id: 'cierre', label: 'Cierre, revisión y anexos' },
];

const TemplateFormContext = createContext(null);

function readStoredFields() {
  try {
    const raw = localStorage.getItem(PLANTILLA_STORAGE_KEY);
    if (!raw) return {};
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object') return {};
    return sanitizePlantillaStorage(p);
  } catch {
    return {};
  }
}

function TemplateFormProvider({ children }) {
  const [fieldValues, setFieldValues] = useState(readStoredFields);

  useEffect(() => {
    try {
      localStorage.setItem(PLANTILLA_STORAGE_KEY, JSON.stringify(fieldValues));
    } catch {
      /* ignore quota */
    }
  }, [fieldValues]);

  const setCampo = useCallback((sectionTitle, fieldName, value) => {
    const key = fieldKey(sectionTitle, fieldName);
    setFieldValues((prev) => ({ ...prev, [key]: value }));
  }, []);

  const value = useMemo(
    () => ({ fieldValues, setFieldValues, setCampo }),
    [fieldValues, setCampo]
  );

  return (
    <TemplateFormContext.Provider value={value}>
      {children}
    </TemplateFormContext.Provider>
  );
}

function useTemplateForm() {
  const ctx = useContext(TemplateFormContext);
  if (!ctx) {
    throw new Error('useTemplateForm debe usarse dentro de TemplateFormProvider');
  }
  return ctx;
}

function countSectionFilled(section, fieldValues) {
  let n = 0;
  for (const f of section.fields) {
    const k = fieldKey(section.title, f);
    const v = fieldValues[k];
    if (v != null && String(v).trim() !== '') n += 1;
  }
  return n;
}

function PrincipalPage() {
  return (
    <div className="principal-shell">
      <iframe
        title="Principal SymbioTIC"
        src="/presentación_v3.html"
        className="principal-frame"
      />
    </div>
  );
}

function ApiStatusPill({ apiConn, onRecheck, compact }) {
  const phase = apiConn.phase;
  let label = 'Estado desconocido';
  if (phase === 'checking') label = 'Comprobando API…';
  else if (phase === 'connected' && apiConn.geminiConfigured)
    label = 'API conectada · Gemini configurado';
  else if (phase === 'connected' && !apiConn.geminiConfigured)
    label =
      'API conectada · Falta GEMINI_API_KEY (ponla en .env o .env.local y reinicia el servidor)';
  else if (phase === 'offline') label = 'Sin conexión con la API (¿npm run server?)';
  else if (phase === 'error') label = `API respondió error HTTP ${apiConn.httpStatus ?? '—'}`;
  else if (phase === 'no_config')
    label = 'Build sin comprobación: define VITE_API_BASE_URL o usa npm run dev';

  const warnGemini = phase === 'connected' && apiConn.geminiConfigured === false;

  return (
    <div
      className={`ip-api-status ip-api-status--${phase}${compact ? ' ip-api-status--compact' : ''}${warnGemini ? ' ip-api-status--warn' : ''}`}
      role="status"
    >
      <span className="ip-api-status-dot" aria-hidden />
      <span className="ip-api-status-text">{label}</span>
      {onRecheck && phase !== 'no_config' ? (
        <button type="button" className="ip-api-status-recheck" onClick={onRecheck}>
          Recomprobar
        </button>
      ) : null}
    </div>
  );
}

function buildBriefingPayload({
  convocatoriaId,
  convocatoriaNombre,
  textoOficialConvocatoria,
  referenciaDocumentoConvocatoria,
  etapaId,
  metaSesion,
  plazoCierre,
  equipoInstitucion,
  riesgosDudas,
}) {
  return {
    convocatoriaId,
    convocatoriaNombre,
    referenciaDocumentoConvocatoria: referenciaDocumentoConvocatoria.trim() || null,
    textoOficialConvocatoria: textoOficialConvocatoria.trim() || null,
    etapaId,
    metaSesion: metaSesion.trim(),
    plazoCierre: plazoCierre.trim() || null,
    equipoInstitucion: equipoInstitucion.trim() || null,
    riesgosDudas: riesgosDudas.trim() || null,
  };
}

function InicioProyectoPage() {
  const navigate = useNavigate();
  const { setFieldValues } = useTemplateForm();
  const [convocatoriaId, setConvocatoriaId] = useState('');
  const [etapaId, setEtapaId] = useState('');
  const [metaSesion, setMetaSesion] = useState('');
  const [plazoCierre, setPlazoCierre] = useState('');
  const [referenciaDocumentoConvocatoria, setReferenciaDocumentoConvocatoria] = useState('');
  const [textoOficialConvocatoria, setTextoOficialConvocatoria] = useState('');
  const [equipoInstitucion, setEquipoInstitucion] = useState('');
  const [riesgosDudas, setRiesgosDudas] = useState('');
  const [iaEnvioEstado, setIaEnvioEstado] = useState(null);
  const [apiConn, setApiConn] = useState({
    phase: 'checking',
    geminiConfigured: null,
    httpStatus: null,
  });

  const convSeleccionada = useMemo(
    () => CONVOCATORIAS.find((c) => c.id === convocatoriaId),
    [convocatoriaId]
  );

  useEffect(() => {
    try {
      if (convocatoriaId) {
        localStorage.setItem(BRIEFING_CONVO_ID_KEY, convocatoriaId);
        localStorage.setItem(BRIEFING_CONVO_NOMBRE_KEY, convSeleccionada?.nombre ?? '');
      }
    } catch {
      /* ignore */
    }
  }, [convocatoriaId, convSeleccionada]);

  const comprobarApi = useCallback(async () => {
    if (!canPostToApi) {
      setApiConn({
        phase: 'no_config',
        geminiConfigured: null,
        httpStatus: null,
      });
      return;
    }
    setApiConn((prev) => ({
      ...prev,
      phase: 'checking',
      geminiConfigured: null,
      httpStatus: null,
    }));
    try {
      const res = await fetch(apiUrl(API_HEALTH_PATH), { method: 'GET' });
      if (!res.ok) {
        setApiConn({
          phase: 'error',
          geminiConfigured: null,
          httpStatus: res.status,
        });
        return;
      }
      const data = await res.json().catch(() => ({}));
      setApiConn({
        phase: 'connected',
        geminiConfigured: data.geminiConfigured === true,
        httpStatus: res.status,
      });
    } catch {
      setApiConn({
        phase: 'offline',
        geminiConfigured: null,
        httpStatus: null,
      });
    }
  }, []);

  useEffect(() => {
    comprobarApi();
    const id = setInterval(comprobarApi, 25000);
    return () => clearInterval(id);
  }, [comprobarApi]);

  const briefingCompleto = Boolean(convocatoriaId && etapaId && metaSesion.trim());

  const aplicarEjemplo = useCallback((index) => {
    const ex = BRIEFING_EXAMPLES[index];
    if (!ex) return;
    setConvocatoriaId(ex.convocatoriaId);
    setEtapaId(ex.etapaId);
    setMetaSesion(ex.metaSesion);
    setPlazoCierre(ex.plazoCierre);
    setReferenciaDocumentoConvocatoria(ex.referenciaDocumentoConvocatoria);
    setTextoOficialConvocatoria(ex.textoOficialConvocatoria);
    setEquipoInstitucion(ex.equipoInstitucion);
    setRiesgosDudas(ex.riesgosDudas);
    setIaEnvioEstado(null);
  }, []);

  const borrarTodo = useCallback(() => {
    if (
      !window.confirm(
        '¿Borrar todo el briefing y vaciar la plantilla guardada en este navegador? Esta acción no se puede deshacer.'
      )
    ) {
      return;
    }
    setConvocatoriaId('');
    setEtapaId('');
    setMetaSesion('');
    setPlazoCierre('');
    setReferenciaDocumentoConvocatoria('');
    setTextoOficialConvocatoria('');
    setEquipoInstitucion('');
    setRiesgosDudas('');
    setIaEnvioEstado(null);
    setFieldValues({});
    try {
      localStorage.removeItem(PLANTILLA_STORAGE_KEY);
      localStorage.removeItem(BRIEFING_CONVO_ID_KEY);
      localStorage.removeItem(BRIEFING_CONVO_NOMBRE_KEY);
    } catch {
      /* ignore */
    }
  }, [setFieldValues]);

  const enviarBriefingALaIA = useCallback(async () => {
    if (!briefingCompleto) return;
    const payload = buildBriefingPayload({
      convocatoriaId,
      convocatoriaNombre: convSeleccionada?.nombre ?? null,
      textoOficialConvocatoria,
      referenciaDocumentoConvocatoria,
      etapaId,
      metaSesion,
      plazoCierre,
      equipoInstitucion,
      riesgosDudas,
    });
    const body = buildSymbioticApiBody(payload);

    if (import.meta.env.DEV) {
      console.info('[SymbioTIC] briefing + prompts', body);
    }

    if (!canPostToApi) {
      setIaEnvioEstado({
        ok: true,
        en: Date.now(),
        payload,
        body,
        apiSkipped: true,
        apiMessage:
          'Sin URL de API: en producción define VITE_API_BASE_URL. El cuerpo listo para la API está en consola (modo dev).',
      });
      return;
    }

    setIaEnvioEstado({
      ok: true,
      en: Date.now(),
      payload,
      body,
      apiPending: true,
    });

    const pathNorm = API_BRIEFING_PATH.startsWith('/') ? API_BRIEFING_PATH : `/${API_BRIEFING_PATH}`;
    const requestUrl = apiUrl(pathNorm);

    try {
      const res = await fetch(requestUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const text = await res.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = { raw: text };
      }

      let templateApplied = null;
      let templateParseWarning = null;
      let templateNotes = null;
      let templateSkippedKeys = null;

      if (
        res.ok &&
        data &&
        data.ok === true &&
        typeof data.text === 'string'
      ) {
        const parsed = parseTemplateFieldMapFromGeminiText(data.text);
        templateNotes = parsed.notes;
        templateSkippedKeys =
          parsed.skippedKeys?.length > 0 ? parsed.skippedKeys : null;
        const n = Object.keys(parsed.fields).length;
        if (n > 0) {
          setFieldValues((prev) =>
            sanitizePlantillaStorage({ ...prev, ...parsed.fields })
          );
          templateApplied = n;
        } else {
          templateParseWarning =
            parsed.error ??
            'No se reconocieron campos de plantilla en el JSON de la IA (claves tipo "Sección::Campo"). Revisa la respuesta o amplía la meta de sesión.';
        }
      }

      setIaEnvioEstado((prev) => ({
        ...prev,
        apiPending: false,
        apiOk: res.ok,
        apiStatus: res.status,
        apiData: data,
        templateApplied,
        templateParseWarning,
        templateNotes,
        templateSkippedKeys,
      }));
    } catch (err) {
      setIaEnvioEstado((prev) => ({
        ...prev,
        apiPending: false,
        apiOk: false,
        apiError: err instanceof Error ? err.message : String(err),
      }));
    }
  }, [
    briefingCompleto,
    convocatoriaId,
    convSeleccionada,
    etapaId,
    metaSesion,
    plazoCierre,
    textoOficialConvocatoria,
    referenciaDocumentoConvocatoria,
    equipoInstitucion,
    riesgosDudas,
    apiUrl,
    setFieldValues,
  ]);

  return (
    <div className="ip-page">
      <header className="ip-topbar">
        <div className="ip-topbar-inner">
          <div className="ip-brand">
            <span className="ip-brand-mark">SymbioTIC</span>
            <span className="ip-brand-sub">Briefing inicial · la plantilla vive en otra pantalla</span>
          </div>
          <nav className="ip-topnav">
            <ApiStatusPill apiConn={apiConn} onRecheck={comprobarApi} compact />
            <Link className="ip-back" to="/plantilla-llena">
              Ir a plantilla llena →
            </Link>
            <Link className="ip-back" to="/principal">
              ← Presentación
            </Link>
          </nav>
        </div>
      </header>

      <div className="ip-workspace ip-workspace--stack">
        <section className="ip-context" aria-label="Datos que necesita la API o la IA">
          <h1 className="ip-hero-title">Briefing: solo los campos iniciales</h1>
          <p className="ip-hero-lead">
            En esta pantalla concentras <strong>el contexto para la IA</strong> (y luego para la API). Los{' '}
            <strong>9 bloques y todos los campos</strong> de la plantilla general están en{' '}
            <Link to="/plantilla-llena" className="ip-inline-link">
              /plantilla-llena
            </Link>
            : ahí verás o editarás lo que la IA vaya completando, campo por campo.
          </p>

          <div className="ip-demo-bar">
            <div className="ip-demo-actions">
              <button type="button" className="ip-btn-secondary" onClick={() => aplicarEjemplo(0)}>
                {BRIEFING_EXAMPLES[0]?.label ?? 'Ejemplo 1'}
              </button>
              <button type="button" className="ip-btn-secondary" onClick={() => aplicarEjemplo(1)}>
                {BRIEFING_EXAMPLES[1]?.label ?? 'Ejemplo 2'}
              </button>
              <button type="button" className="ip-btn-danger" onClick={borrarTodo}>
                Borrar todo
              </button>
            </div>
            <ApiStatusPill apiConn={apiConn} onRecheck={comprobarApi} />
            <p className="ip-api-pill">
              Endpoint: <code>{apiUrl(API_HEALTH_PATH)}</code>
              <span className="ip-muted"> · POST </span>
              <code>{apiUrl(API_BRIEFING_PATH)}</code>
              {!API_BASE_URL ? (
                <span className="ip-muted"> (en dev, rutas relativas vía proxy Vite → :3000)</span>
              ) : null}
            </p>
          </div>

          <section className="ip-block">
            <h2 className="ip-block-title">1. ¿A qué convocatoria apunta el proyecto?</h2>
            <p className="ip-intent">
              <strong>Intención para la IA:</strong> fijar el <em>marco institucional y el género</em> de la
              postulación (lenguaje, lógica de financiación, tipo de anexo). Así el modelo no redacta como si fuera
              otra fuente: alinea vocabulario, estructura típica y prioridades de ese ecosistema (p. ej. HEU vs
              territorial vs Erasmus+).
            </p>
            <p className="ip-block-hint">Elige la que mejor encaje; si no está en la lista, usa “Otra”.</p>
            <div className="ip-convoc-grid" role="radiogroup" aria-label="Convocatoria">
              {CONVOCATORIAS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={convocatoriaId === c.id}
                  className={`ip-convoc-card${convocatoriaId === c.id ? ' ip-convoc-card--active' : ''}`}
                  onClick={() => setConvocatoriaId(c.id)}
                >
                  <span className="ip-convoc-name">{c.nombre}</span>
                  <span className="ip-convoc-desc">{c.hint}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="ip-block ip-block--doc">
            <h2 className="ip-block-title">1 bis. Lo que dice la convocatoria (documento oficial)</h2>
            <p className="ip-intent">
              <strong>Intención para la IA:</strong> dar la <em>fuente de verdad textual</em>: criterios de evaluación,
              elegibilidad, productos obligatorios, límites de página, cofinanciación, TRL esperado, etc. Sin esto el
              modelo solo “infiere” desde el tipo 1; con esto puede ceñirse a lo que <em>esa</em> convocatoria pide y
              citar o respetar reglas concretas.
            </p>
            <p className="ip-block-hint">
              Pega bases, anexos, tablas de criterios o extractos del portal/PDF. Cuanto más específico, menos alucinación
              sobre requisitos.
            </p>
            <label className="ip-label">
              <span>Referencia del documento (opcional)</span>
              <input
                className="ip-input"
                value={referenciaDocumentoConvocatoria}
                onChange={(ev) => setReferenciaDocumentoConvocatoria(ev.target.value)}
                placeholder="Ej: CTI 2026 · Anexo 2 · URL del PDF o código en el portal"
              />
            </label>
            <label className="ip-label">
              <span>Texto de la convocatoria</span>
              <textarea
                className="ip-textarea ip-textarea--xl"
                value={textoOficialConvocatoria}
                onChange={(ev) => setTextoOficialConvocatoria(ev.target.value)}
                placeholder="Copia y pega los apartados relevantes: objetivos de la convocatoria, elegibilidad, productos exigidos, página máxima, cronograma, contrapartida, etc."
                aria-label="Texto oficial o extracto de la convocatoria"
              />
            </label>
          </section>

          <section className="ip-block">
            <h2 className="ip-block-title">2. ¿En qué etapa estás?</h2>
            <p className="ip-intent">
              <strong>Intención para la IA:</strong> contextualizar el estado del proyecto (tono y formulación: p. ej. “en
              exploración”, “listo para cierre”). Por defecto SymbioTIC pide siempre <strong>los 64 campos</strong> con{' '}
              <strong>párrafos completos</strong>, incluso si eliges idea o prepropuesta: la etapa no acorta la plantilla ni el
              volumen de texto salvo que lo indiques tú en el paso 3. En{' '}
              <Link to="/plantilla-llena" className="ip-inline-link">
                plantilla llena
              </Link>{' '}
              siguen siendo los mismos 9 bloques. Los límites de páginas del anexo van en 1 bis.
            </p>
            <div className="ip-chips" role="group" aria-label="Etapa del proyecto">
              {ETAPAS.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  className={`ip-chip${etapaId === e.id ? ' ip-chip--active' : ''}`}
                  onClick={() => setEtapaId(e.id)}
                >
                  {e.label}
                </button>
              ))}
            </div>
          </section>

          <section className="ip-block">
            <h2 className="ip-block-title">3. ¿Qué quieres lograr en esta sesión?</h2>
            <p className="ip-intent">
              <strong>Intención para la IA:</strong> definir la <em>tarea explícita de esta interacción</em> (la
              instrucción principal del prompt). El modelo usa 1, 1 bis y 2 como contexto; el punto 3 le dice qué debe
              producir <strong>ahora</strong>: priorizar secciones, generar borrador de rutas de la plantilla,
              contrastar con criterios, etc. El destino de salida sigue siendo los campos de{' '}
              <Link to="/plantilla-llena" className="ip-inline-link">
                /plantilla-llena
              </Link>
              .
            </p>
            <p className="ip-block-hint">
              Ejemplos: ordenar problema e hipótesis, bosquejar objetivos alineados al documento pegado, proponer
              cronograma de 18 meses, o pulir solo el resumen ejecutivo.
            </p>
            <label className="ip-label">
              <span className="visually-hidden">Meta de la sesión</span>
              <textarea
                className="ip-textarea ip-textarea--tall"
                value={metaSesion}
                onChange={(ev) => setMetaSesion(ev.target.value)}
                placeholder="Describe en 2–4 frases tu prioridad hoy…"
              />
            </label>
          </section>

          <section className="ip-block ip-block--compact">
            <h2 className="ip-block-title">4. Contexto que suele cambiar el rumbo (opcional)</h2>
            <p className="ip-intent">
              <strong>Intención para la IA:</strong> inyectar <em>restricciones y hechos duros</em> que condicionan
              cualquier propuesta: tiempo hasta el cierre, quiénes son actores ya definidos, techos de presupuesto,
              límites éticos o de datos. Reduce respuestas genéricas que chocarían con tu realidad.
            </p>
            <label className="ip-label">
              <span>Fecha límite o ventana de la convocatoria</span>
              <input
                className="ip-input"
                value={plazoCierre}
                onChange={(ev) => setPlazoCierre(ev.target.value)}
                placeholder="Ej: cierre 15 ago 2026 · o ventana continua"
              />
            </label>
            <label className="ip-label">
              <span>Equipo e institución ya definidos</span>
              <textarea
                className="ip-textarea"
                value={equipoInstitucion}
                onChange={(ev) => setEquipoInstitucion(ev.target.value)}
                placeholder="Ej: UNIMINUTO lidera, socio X en territorio Y…"
              />
            </label>
            <label className="ip-label">
              <span>Riesgos, dudas o restricciones</span>
              <textarea
                className="ip-textarea"
                value={riesgosDudas}
                onChange={(ev) => setRiesgosDudas(ev.target.value)}
                placeholder="Ej: presupuesto tope, TRL actual, datos sensibles…"
              />
            </label>
          </section>

          <div className={`ip-briefing-status${briefingCompleto ? ' ip-briefing-status--ok' : ''}`}>
            {briefingCompleto ? (
              <>
                <strong>Pasos 1, 2 y 3 listos.</strong> El texto oficial (1 bis) y el bloque 4 son opcionales pero
                mejoran mucho la respuesta de la IA. Luego: paso 5 y, cuando exista la API, revisar el resultado en{' '}
                <Link to="/plantilla-llena" className="ip-inline-link">
                  plantilla llena
                </Link>
                .
              </>
            ) : (
              <>
                Completa <strong>1, 2 y 3</strong> para poder enviar el briefing a la IA. Abre la plantilla cuando quieras
                desde el menú superior.
              </>
            )}
          </div>

          <section className="ip-block ip-block--ia">
            <h2 className="ip-block-title">5. Momento en que entra la IA (Gemini / API)</h2>
            <p className="ip-intent">
              <strong>Intención de este paso:</strong> disparar el ensamblaje del briefing (1 + 1 bis + 2 + 3 + 4) en un
              único payload hacia el backend; ahí se construye el prompt y se llama al modelo. Hasta entonces todo es solo
              captura local: la IA no “lee” nada automáticamente.
            </p>
            <ul className="ip-ia-timeline">
              <li>
                <strong>Mientras completas el briefing:</strong> solo guardas información. <strong>La IA no se ejecuta</strong>{' '}
                hasta que pulses el botón de abajo.
              </li>
              <li>
                <strong>Al enviar:</strong> el back llama a Gemini. Si el JSON es válido, los campos se guardan aquí y se
                habilita <strong>Revisar plantilla llena</strong> para que tú decidas cuándo pasar a la pantalla de los 9
                bloques.
              </li>
            </ul>
            <div className="ip-ia-actions">
              <button
                type="button"
                className="ip-primary"
                disabled={!briefingCompleto}
                onClick={enviarBriefingALaIA}
              >
                Enviar briefing a la IA
              </button>
              {!briefingCompleto ? (
                <span className="ip-ia-actions-hint">Activa el botón completando los pasos 1, 2 y 3.</span>
              ) : null}
            </div>
            {iaEnvioEstado?.ok ? (
              <div className="ip-ia-feedback" role="status">
                {iaEnvioEstado.apiSkipped ? (
                  <p className="ip-ia-feedback-p">
                    <strong>Listo en cliente.</strong> {iaEnvioEstado.apiMessage} Revisa la consola para ver el objeto{' '}
                    <code>briefing + prompts</code>.
                  </p>
                ) : null}
                {iaEnvioEstado.apiPending ? (
                  <p className="ip-ia-feedback-p">
                    Enviando a <code>{apiUrl(API_BRIEFING_PATH)}</code>…
                  </p>
                ) : null}
                {iaEnvioEstado.apiOk === true ? (
                  <p className="ip-ia-feedback-p">
                    <strong>Respuesta API ({iaEnvioEstado.apiStatus}):</strong>{' '}
                    <code className="ip-code-inline">
                      {JSON.stringify(iaEnvioEstado.apiData).slice(0, 800)}
                      {JSON.stringify(iaEnvioEstado.apiData).length > 800 ? '…' : ''}
                    </code>
                  </p>
                ) : null}
                {iaEnvioEstado.apiOk === false && iaEnvioEstado.apiError ? (
                  <p className="ip-ia-feedback-p ip-ia-feedback-p--err">
                    <strong>Error de red o CORS:</strong> {iaEnvioEstado.apiError}
                  </p>
                ) : null}
                {iaEnvioEstado.apiOk === false &&
                iaEnvioEstado.apiStatus != null &&
                !iaEnvioEstado.apiError ? (
                  <p className="ip-ia-feedback-p ip-ia-feedback-p--err">
                    <strong>HTTP {iaEnvioEstado.apiStatus}</strong> — endpoint{' '}
                    <code>{API_BRIEFING_PATH}</code>. Cuerpo:{' '}
                    <code className="ip-code-inline">
                      {JSON.stringify(iaEnvioEstado.apiData).slice(0, 600)}
                    </code>
                  </p>
                ) : null}
                {!iaEnvioEstado.apiSkipped &&
                iaEnvioEstado.apiOk === true &&
                typeof iaEnvioEstado.templateApplied === 'number' ? (
                  <p className="ip-ia-feedback-p">
                    <strong>Listo para revisar:</strong> se volcaron{' '}
                    <strong>{iaEnvioEstado.templateApplied}</strong> campo(s); ya están guardados en este navegador. Usa el
                    botón de abajo cuando quieras abrir la plantilla.
                  </p>
                ) : null}
                {!iaEnvioEstado.apiSkipped &&
                iaEnvioEstado.apiOk === true &&
                iaEnvioEstado.templateParseWarning ? (
                  <p className="ip-ia-feedback-p ip-ia-feedback-p--warn">
                    <strong>Volcado parcial o manual:</strong> {iaEnvioEstado.templateParseWarning}
                    {iaEnvioEstado.templateSkippedKeys?.length ? (
                      <>
                        {' '}
                        Claves no reconocidas:{' '}
                        <code className="ip-code-inline">
                          {iaEnvioEstado.templateSkippedKeys.slice(0, 12).join(', ')}
                          {iaEnvioEstado.templateSkippedKeys.length > 12 ? '…' : ''}
                        </code>
                      </>
                    ) : null}
                  </p>
                ) : null}
                {!iaEnvioEstado.apiSkipped &&
                iaEnvioEstado.apiOk === true &&
                iaEnvioEstado.templateNotes ? (
                  <p className="ip-ia-feedback-p ip-ia-feedback-p--muted">
                    <strong>Notas de la IA (_notas):</strong> {iaEnvioEstado.templateNotes}
                  </p>
                ) : null}
              </div>
            ) : null}
            {iaEnvioEstado?.ok &&
            !iaEnvioEstado.apiSkipped &&
            !iaEnvioEstado.apiPending &&
            iaEnvioEstado.apiOk === true ? (
              <div className="ip-ia-review-row">
                <button
                  type="button"
                  className="ip-btn-outline ip-ia-review-cta"
                  disabled={
                    typeof iaEnvioEstado.templateApplied !== 'number' ||
                    iaEnvioEstado.templateApplied < 1
                  }
                  onClick={() => navigate('/plantilla-llena')}
                >
                  Revisar plantilla llena →
                </button>
                <p className="ip-ia-review-hint">
                  {typeof iaEnvioEstado.templateApplied === 'number' &&
                  iaEnvioEstado.templateApplied > 0 ? (
                    <>
                      Volcado validado: <strong>{iaEnvioEstado.templateApplied}</strong> campo(s) listos en esta sesión.
                    </>
                  ) : (
                    <>
                      Este botón se activa cuando haya al menos un campo reconocido en el JSON de la IA. Si la respuesta fue
                      solo texto, reenvía pidiendo solo JSON o copia desde la vista de respuesta. La plantilla sigue
                      disponible en el menú.
                    </>
                  )}
                </p>
              </div>
            ) : null}
          </section>

          <p className="ip-footnote">
            Tras un envío exitoso con JSON reconocible, los datos quedan guardados; tú eliges cuándo pulsar{' '}
            <strong>Revisar plantilla llena</strong>. Si la IA devuelve solo prosa, copia a mano o reenvía pidiendo solo JSON.
          </p>

          <div className="ip-briefing-bridge">
            <h2 className="ip-briefing-bridge-title">Del briefing a la plantilla (9 bloques)</h2>
            <p className="ip-briefing-bridge-lead">
              El objetivo del briefing es que la IA (vía API) te ayude a <strong>rellenar la misma plantilla</strong>: 9
              secciones y todos los campos de cada una. No es un informe paralelo de 230 páginas: es contenido por campo,
              con más o menos detalle según el paso 2.
            </p>
            <p className="ip-briefing-bridge-lead">
              <Link to="/plantilla-llena" className="ip-btn-outline">
                Abrir plantilla llena →
              </Link>
            </p>
            <p className="ip-briefing-bridge-lead ip-briefing-bridge-lead--muted">
              Vista previa del orden de secciones:
            </p>
            <ol className="ip-briefing-bridge-list">
              {GENERAL_SECTIONS.map((s, idx) => (
                <li key={s.title}>
                  <span className="ip-briefing-bridge-ix">{idx + 1}</span>
                  <span>{s.title}</span>
                  <span className="ip-briefing-bridge-n">{s.fields.length} campos</span>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </div>
    </div>
  );
}

function PlantillaLlenaPage() {
  const { fieldValues, setCampo } = useTemplateForm();
  const sectionsRef = useRef(null);

  const convocatoriaGuardada = useMemo(() => {
    try {
      const nombre = localStorage.getItem(BRIEFING_CONVO_NOMBRE_KEY);
      const cid = localStorage.getItem(BRIEFING_CONVO_ID_KEY);
      if (nombre && cid) return { id: cid, nombre };
      return null;
    } catch {
      return null;
    }
  }, []);

  const totalCamposPlantilla = useMemo(
    () => GENERAL_SECTIONS.reduce((n, s) => n + s.fields.length, 0),
    []
  );

  const camposConTexto = useMemo(
    () => Object.values(fieldValues).filter((v) => v != null && String(v).trim() !== '').length,
    [fieldValues]
  );

  const progressPct = totalCamposPlantilla
    ? Math.round((camposConTexto / totalCamposPlantilla) * 100)
    : 0;

  const goSection = useCallback((idx) => {
    const el = document.getElementById(`pl-sec-${idx}`);
    if (el) {
      el.open = true;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const expandAllSections = useCallback(() => {
    sectionsRef.current?.querySelectorAll('details.ip-pl-section').forEach((d) => {
      d.open = true;
    });
  }, []);

  const collapseAllSections = useCallback(() => {
    sectionsRef.current?.querySelectorAll('details.ip-pl-section').forEach((d) => {
      d.open = false;
    });
  }, []);

  return (
    <div className="ip-page">
      <header className="ip-topbar">
        <div className="ip-topbar-inner">
          <div className="ip-brand">
            <span className="ip-brand-mark">SymbioTIC</span>
            <span className="ip-brand-sub">Plantilla llena · vista por bloques</span>
          </div>
          <nav className="ip-topnav">
            <Link className="ip-back" to="/inicio-proyecto">
              ← Briefing inicial
            </Link>
            <Link className="ip-back" to="/principal">
              Presentación
            </Link>
          </nav>
        </div>
      </header>

      <div className="ip-workspace ip-workspace--stack ip-workspace--plantilla">
        <div className="ip-template-intro">
          <h1 className="ip-hero-title">Plantilla general</h1>
          <p className="ip-hero-lead">
            Nueve bloques en acordeón: abre el que necesites; dentro, cada campo es etiqueta + caja de texto (sin subplegados).
            Se guarda en este navegador. Contexto en{' '}
            <Link to="/inicio-proyecto" className="ip-inline-link">
              /inicio-proyecto
            </Link>
            .
          </p>
        </div>

        <div className="ip-pl-summary-card">
          <div className="ip-pl-summary-top">
            <div>
              <h2 className="ip-pl-summary-title">Progreso</h2>
              <p className="ip-pl-summary-meta">
                {camposConTexto} de {totalCamposPlantilla} campos con contenido · {GENERAL_SECTIONS.length} bloques
              </p>
            </div>
            <div className="ip-pl-summary-actions">
              <button type="button" className="ip-btn-secondary ip-pl-toolbtn" onClick={expandAllSections}>
                Abrir todos los bloques
              </button>
              <button type="button" className="ip-btn-secondary ip-pl-toolbtn" onClick={collapseAllSections}>
                Cerrar todos
              </button>
            </div>
          </div>
          <div
            className="ip-pl-progress-wrap"
            role="progressbar"
            aria-valuenow={camposConTexto}
            aria-valuemin={0}
            aria-valuemax={totalCamposPlantilla}
            aria-label="Campos completados"
          >
            <div className="ip-pl-progress-bar">
              <div className="ip-pl-progress-fill" style={{ width: `${progressPct}%` }} />
            </div>
            <span className="ip-pl-progress-label">{progressPct}%</span>
          </div>
        </div>

        <div className="ip-pl-layout">
          <nav className="ip-pl-toc" aria-label="Ir a bloque">
            <p className="ip-pl-toc-head">Índice</p>
            <ol className="ip-pl-toc-list">
              {GENERAL_SECTIONS.map((s, i) => {
                const filled = countSectionFilled(s, fieldValues);
                const tot = s.fields.length;
                const done = filled === tot;
                return (
                  <li key={s.title}>
                    <button type="button" className="ip-pl-toc-btn" onClick={() => goSection(i)}>
                      <span className="ip-pl-toc-ix">{i + 1}</span>
                      <span className="ip-pl-toc-name">{s.title}</span>
                      <span className={`ip-pl-toc-stat${done ? ' ip-pl-toc-stat--done' : ''}`}>
                        {filled}/{tot}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>

          <div className="ip-pl-main" ref={sectionsRef}>
            <div className="ip-pl-convoc">
              <p className="ip-pl-convoc-p">
                {convocatoriaGuardada ? (
                  <>
                    Convocatoria (briefing): <strong>{convocatoriaGuardada.nombre}</strong>{' '}
                    <span className="ip-muted">({convocatoriaGuardada.id})</span>
                  </>
                ) : (
                  <>
                    Sin convocatoria guardada.{' '}
                    <Link to="/inicio-proyecto" className="ip-inline-link">
                      Definirla en el briefing
                    </Link>
                  </>
                )}
              </p>
            </div>

            {GENERAL_SECTIONS.map((section, idx) => {
              const filled = countSectionFilled(section, fieldValues);
              const tot = section.fields.length;
              const secPct = tot ? Math.round((filled / tot) * 100) : 0;
              return (
                <details key={section.title} id={`pl-sec-${idx}`} className="ip-pl-section">
                  <summary className="ip-pl-section-summary">
                    <span className="ip-pl-section-ix">{idx + 1}</span>
                    <div className="ip-pl-section-mid">
                      <span className="ip-pl-section-title">{section.title}</span>
                      <span className="ip-pl-section-bar" aria-hidden>
                        <span className="ip-pl-section-bar-fill" style={{ width: `${secPct}%` }} />
                      </span>
                    </div>
                    <span className="ip-pl-section-end">
                      <span className="ip-pl-section-stat">{filled}/{tot}</span>
                      <span className="ip-pl-chevron" aria-hidden />
                    </span>
                  </summary>
                  <div className="ip-pl-fields">
                    {section.fields.map((field, fi) => {
                      const k = fieldKey(section.title, field);
                      const domId = `pl-field-${idx}-${fi}`;
                      return (
                        <div key={field} className="ip-pl-field">
                          <label className="ip-pl-field-label" htmlFor={domId}>
                            {field}
                          </label>
                          <textarea
                            id={domId}
                            className="ip-textarea ip-pl-textarea"
                            value={fieldValues[k] ?? ''}
                            onChange={(ev) => setCampo(section.title, field, ev.target.value)}
                            placeholder={`Redacta o pega ${field.toLowerCase()}…`}
                            aria-label={field}
                            rows={5}
                          />
                        </div>
                      );
                    })}
                  </div>
                </details>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <TemplateFormProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/principal" replace />} />
          <Route path="/principal" element={<PrincipalPage />} />
          <Route path="/inicio-proyecto" element={<InicioProyectoPage />} />
          <Route path="/plantilla-llena" element={<PlantillaLlenaPage />} />
        </Routes>
      </BrowserRouter>
    </TemplateFormProvider>
  );
}
