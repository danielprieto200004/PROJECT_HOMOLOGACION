/** Esquema único de la plantilla general (9 bloques). Debe coincidir con las claves en localStorage. */

export const GENERAL_SECTIONS = [
  { title: 'Identificacion general', fields: ['Titulo del proyecto', 'Acronimo / codigo', 'Area de conocimiento', 'Tipo de proyecto', 'Duracion (meses)', 'Linea tematica principal', 'Palabras clave', 'Departamento(s) de impacto', 'Resumen ejecutivo', 'Abstract en ingles'] },
  { title: 'Problema y justificacion', fields: ['Planteamiento del problema', 'Pregunta(s) de investigacion', 'Demanda territorial', 'Justificacion', 'Alineacion con politicas nacionales', 'Alineacion con prioridades internacionales'] },
  { title: 'Marco teorico y estado del arte', fields: ['Marco teorico', 'Estado del arte', 'Nivel TRL', 'Resultados previos del equipo'] },
  { title: 'Objetivos', fields: ['Hipotesis o supuestos de trabajo', 'Objetivo general', 'Objetivos especificos', 'Alcance y limitaciones'] },
  { title: 'Metodologia', fields: ['Enfoque metodologico', 'Metodologia detallada', 'Paquetes de trabajo / WPs', 'Riesgos y mitigacion', 'Consideraciones eticas'] },
  { title: 'Equipo e instituciones', fields: ['Entidad ejecutora', 'Tipo de entidad', 'NIT / PIC', 'Grupo de investigacion', 'Investigador principal', 'CvLac / ORCID', 'Co-investigadores y socios', 'Experiencia previa', 'Talento humano a vincular', 'Enfoque diferencial e inclusion'] },
  { title: 'Cronograma, productos e indicadores', fields: ['Cronograma general', 'Hitos principales', 'Productos de conocimiento', 'Productos de formacion', 'Productos de innovacion', 'Divulgacion y apropiacion social', 'Indicadores de resultado'] },
  { title: 'Presupuesto', fields: ['Valor total', 'Valor solicitado', 'Contrapartida', 'Fuentes de financiacion', 'Valor en EUR', 'Rubro personal', 'Rubro equipos y materiales', 'Overhead / costos indirectos', 'Viajes y viaticos', 'Subcontratacion', 'Justificacion del presupuesto'] },
  { title: 'Impacto y sostenibilidad', fields: ['Impacto cientifico y tecnologico', 'Impacto social y territorial', 'Impacto economico', 'Propiedad intelectual y acceso abierto', 'Plan de sostenibilidad', 'Plan de diseminacion', 'Escalabilidad y replicabilidad'] },
];

export function fieldKey(sectionTitle, fieldName) {
  return `${sectionTitle}::${fieldName}`;
}
