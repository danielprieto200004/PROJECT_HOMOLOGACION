# HOMOLOGACION_PROYECTOS

Plataforma para construir una **plantilla general de proyectos de investigación** con apoyo de IA y, a partir de esa base, adaptar el contenido a convocatorias específicas.

---

## Cómo levantar el proyecto otra vez (local)

1. Abre una terminal en la carpeta del repo (`HOMOLOGACION_PROYECTOS`).
2. Dependencias: `npm install`
3. **Clave Gemini (servidor):** en la raíz del repo, en **`.env`** o **`.env.local`**, añade exactamente:
   ```env
   GEMINI_API_KEY=tu_clave_aqui
   ```
   (sin espacios alrededor del `=`). El `server.js` lee **ambos** archivos; `.env.local` pisa claves repetidas. Guía: [Google AI Studio](https://aistudio.google.com/apikey). **No** uses `VITE_GEMINI_*` en el front. **Importante:** después de guardar, para el servidor (**Ctrl+C**) y vuelve a ejecutar `npm run dev:all` o `npm run server`.
4. **Un solo comando (recomendado):** `npm run dev:all`  
   Arranca **API** en `http://localhost:3000` y **Vite** en un puerto tipo `5173` o `5176`. Abre en el navegador la URL que muestre Vite (línea `Local:` en la consola).
5. **Alternativa (dos terminales):** en una `npm run server`, en la otra `npm run dev`.

Si ves `http proxy error` / `ECONNREFUSED` en Vite, **no hay nada escuchando en el puerto 3000** (cierra otras ventanas donde hayas dejado `npm run server`, o reinicia con `npm run dev:all`).

Si el **3000** está ocupado por otro programa, en `.env` del servidor puedes usar `PORT=3001` y en `vite.config.js` ajusta el `proxy.target` al mismo puerto (o define `VITE_API_BASE_URL=http://localhost:3001` en `.env.local` y comenta el proxy).

---

## Estado actual del proyecto

Este repositorio quedó en transición de frontend:

- Backend en `Node.js + Express` funcionando en `server.js`.
- Frontend actual en **React + Vite** dentro de `client/`.
- Persistencia local en archivos JSON en `data/projects/`.
- Integración con Google AI (`@google/genai`) para completar campos del proyecto.

> Nota: el frontend anterior en `public/` fue eliminado durante la migración a React.

---

## Stack tecnológico

- **Backend:** Node.js, Express
- **Frontend:** React (Vite)
- **IA:** `@google/genai` (Google AI / Gemini)
- **Config:** dotenv
- **Persistencia:** archivos JSON locales

---

## Estructura principal

```txt
HOMOLOGACION_PROYECTOS/
├─ client/
│  ├─ index.html
│  ├─ vite.config.js
│  └─ src/
│     ├─ App.jsx
│     ├─ main.jsx
│     └─ styles.css
├─ config/
│  ├─ canonical-schema.js
│  ├─ templates.js
│  └─ agent-prompt.js
├─ services/
│  ├─ ai-service.js
│  ├─ storage.js
│  └─ validation.js
├─ data/
│  └─ projects/
├─ .env
├─ .env.example
├─ package.json
└─ server.js
```

---

## Variables de entorno

Crear `.env` (si no existe) con:

```env
GOOGLE_API_KEY=tu_clave_google_ai
PORT=3000
```

Ejemplo base disponible en `.env.example`.

---

## Scripts disponibles

Desde la raíz del proyecto:

- `npm start`  
  Inicia backend en `http://localhost:3000`.

- `npm run dev:web`  
  Inicia frontend React con Vite en `http://localhost:5173` (con proxy a `/api`).

- `npm run build:web`  
  Compila frontend React a `client/dist`.

- `npm run preview:web`  
  Previsualiza build de Vite.

- `npm run dev`  
  Alias actual para backend (`node server.js`).

---

## Formas de correr el proyecto

### Opción A: producción local simple
1. `npm install`
2. `npm run build:web`
3. `npm start`
4. Abrir `http://localhost:3000`

### Opción B: desarrollo frontend (recomendado para UI)
1. Terminal 1: `npm start` (backend)
2. Terminal 2: `npm run dev:web` (frontend React con hot reload)
3. Abrir `http://localhost:5173`

---

## API actual (backend)

- `GET /api/status`
- `GET /api/bootstrap`
- `GET /api/projects/latest`
- `POST /api/projects/save`
- `POST /api/fill-master`
- `POST /api/homologar`
- `POST /api/validate`

### Flujo básico esperado
1. Front solicita `/api/bootstrap`.
2. Usuario pega texto base del proyecto.
3. Front envía texto a `/api/fill-master`.
4. Usuario edita plantilla general.
5. Front guarda con `/api/projects/save`.
6. (Opcional) Adaptación por convocatoria con `/api/homologar`.

---

## Qué hace cada módulo clave

- `config/canonical-schema.js`  
  Define secciones y campos generales del proyecto.

- `config/templates.js`  
  Define convocatorias/plantillas destino.

- `services/ai-service.js`  
  Orquesta extracción y adaptación con IA.

- `services/validation.js`  
  Reglas de validación para base general y plantillas.

- `services/storage.js`  
  Guarda y carga snapshots de proyecto en `data/projects`.

---

## Intencion de la plantilla general (nucleo comun)

La plantilla general debe funcionar como una **base canonica universal**: un documento estructurado que contenga lo esencial que casi todas las convocatorias exigen, para evitar empezar desde cero cada vez.

### Qué debe cubrir siempre

- **Identidad del proyecto:** titulo, resumen, problema, objetivo general y objetivos especificos.
- **Fundamento tecnico/cientifico:** estado del arte, justificacion, enfoque metodologico, actividades y cronograma.
- **Capacidades del equipo:** entidad ejecutora, roles, experiencia previa, talento humano involucrado.
- **Presupuesto y viabilidad:** costo total, valor solicitado, contrapartida, rubros y coherencia financiera.
- **Resultados e impacto:** productos esperados, indicadores, impacto social/economico/cientifico, sostenibilidad.
- **Cumplimiento y gestion:** riesgos, etica, propiedad intelectual, estrategia de diseminacion.

### Convocatorias/metodologias objetivo de homologacion

La base general debe poder traducirse a:

- **MinCiencias (Colombia)**
- **MGA (Metodologia General Ajustada)**
- **Erasmus+**
- **BID**
- **HEU (Horizonte Europa / Horizon Europe)**
- **ZOPP**
- **Marco Logico**

En otras palabras: la plantilla general no reemplaza el formato especifico de cada convocatoria, pero si concentra la informacion clave para que la adaptacion sea mas rapida, consistente y con menos reproceso.

---

## Campos de la plantilla general

Listado completo de campos actuales segun `config/canonical-schema.js`.

### 1) Identificacion general (10 campos)

- Titulo del proyecto
- Acronimo / codigo
- Area de conocimiento
- Tipo de proyecto
- Duracion (meses)
- Linea tematica principal
- Palabras clave
- Departamento(s) de impacto
- Resumen ejecutivo
- Abstract en ingles

### 2) Problema y justificacion (6 campos)

- Planteamiento del problema
- Pregunta(s) de investigacion
- Demanda territorial
- Justificacion
- Alineacion con politicas nacionales
- Alineacion con prioridades internacionales

### 3) Marco teorico y estado del arte (4 campos)

- Marco teorico
- Estado del arte
- Nivel TRL
- Resultados previos del equipo

### 4) Objetivos (4 campos)

- Hipotesis o supuestos de trabajo
- Objetivo general
- Objetivos especificos
- Alcance y limitaciones

### 5) Metodologia (5 campos)

- Enfoque metodologico
- Metodologia detallada
- Paquetes de trabajo / WPs
- Riesgos y mitigacion
- Consideraciones eticas

### 6) Equipo e instituciones (10 campos)

- Entidad ejecutora
- Tipo de entidad
- NIT / PIC
- Grupo de investigacion
- Investigador principal
- CvLac / ORCID
- Co-investigadores y socios
- Experiencia previa
- Talento humano a vincular
- Enfoque diferencial e inclusion

### 7) Cronograma, productos e indicadores (7 campos)

- Cronograma general
- Hitos principales
- Productos de conocimiento
- Productos de formacion
- Productos de innovacion
- Divulgacion y apropiacion social
- Indicadores de resultado

### 8) Presupuesto (11 campos)

- Valor total
- Valor solicitado
- Contrapartida
- Fuentes de financiacion
- Valor en EUR
- Rubro personal
- Rubro equipos y materiales
- Overhead / costos indirectos
- Viajes y viaticos
- Subcontratacion
- Justificacion del presupuesto

### 9) Impacto y sostenibilidad (7 campos)

- Impacto cientifico y tecnologico
- Impacto social y territorial
- Impacto economico
- Propiedad intelectual y acceso abierto
- Plan de sostenibilidad
- Plan de diseminacion
- Escalabilidad y replicabilidad

Total de campos en la plantilla general: **64**.

---

## Observaciones importantes

- La clave `GOOGLE_API_KEY` es obligatoria para funciones IA.
- El proyecto usa almacenamiento local JSON; no hay base de datos.
- Si vas a reiniciar desde cero, este README te sirve como inventario funcional y técnico.

---

## Recomendación para nuevo proyecto desde cero

Si el objetivo es rehacer producto/UI sin herencia:

1. Mantener solo contratos API necesarios (`/api/bootstrap`, `/api/fill-master`, `/api/projects/save`).
2. Rediseñar frontend en React por módulos (`layout`, `editor`, `project-form`, `api-client`).
3. Agregar tests mínimos (unitarios de validación + integración API).
4. Definir un sistema de diseño desde el inicio (tokens, tipografía, componentes base).

---

## Autoría y contexto

Proyecto trabajado para homologación de formulación de proyectos con foco académico/investigación.

README generado para facilitar traspaso y reinicio de desarrollo.

