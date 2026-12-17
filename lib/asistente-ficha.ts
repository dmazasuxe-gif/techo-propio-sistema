/* Catálogo de casillas de la Ficha de Registro que el asistente de voz puede llenar.
   Lo usan el servidor (para explicarle la ficha a la IA y validar su respuesta)
   y el navegador (para aplicar los cambios al formulario). */

export type TipoCampo = "texto" | "dni" | "fecha" | "celular" | "numero" | "opcion";

export interface CampoFicha {
  campo: string;
  etiqueta: string;
  tipo: TipoCampo;
  opciones?: string[];
}

export const ESTADOS_CIVILES = ["Soltero/a", "Casado/a", "Conviviente", "Divorciado/a", "Viudo/a"];
export const ESTADOS_EXPEDIENTE = [
  "Expediente en Revisión",
  "Expediente Inscrito",
  "Expediente Elegible",
  "Expediente No Elegible",
  "Expediente con Código de Proyecto",
  "Expediente Aprobado",
];
export const PARENTESCOS = [
  "Cónyuge / Conviviente",
  "Esposo o Esposa",
  "Mamá",
  "Papá",
  "Hijo o Hija",
  "Hermano o Hermana",
  "Nieto o Nieta",
  "Abuelo o Abuela",
];

export const CAMPOS_FICHA: CampoFicha[] = [
  { campo: "estado", etiqueta: "Estado del registro", tipo: "opcion", opciones: ESTADOS_EXPEDIENTE },
  { campo: "nombres", etiqueta: "Nombres del postulante", tipo: "texto" },
  { campo: "apellidoPaterno", etiqueta: "Apellido paterno", tipo: "texto" },
  { campo: "apellidoMaterno", etiqueta: "Apellido materno", tipo: "texto" },
  { campo: "dniPostulante", etiqueta: "DNI del postulante", tipo: "dni" },
  { campo: "fechaNacimiento", etiqueta: "Fecha de nacimiento", tipo: "fecha" },
  { campo: "celular", etiqueta: "Celular / teléfono", tipo: "celular" },
  { campo: "estadoCivil", etiqueta: "Estado civil", tipo: "opcion", opciones: ESTADOS_CIVILES },
  { campo: "departamento", etiqueta: "Departamento", tipo: "texto" },
  { campo: "provincia", etiqueta: "Provincia", tipo: "texto" },
  { campo: "distrito", etiqueta: "Distrito", tipo: "texto" },
  { campo: "centroPoblado", etiqueta: "Centro poblado", tipo: "texto" },
  { campo: "barrioSector", etiqueta: "Barrio / sector", tipo: "texto" },
  { campo: "calle", etiqueta: "Jr. / Av. / Calle", tipo: "texto" },
  { campo: "manzana", etiqueta: "Manzana (Mz.)", tipo: "texto" },
  { campo: "lote", etiqueta: "Lote (Lt.)", tipo: "texto" },
  { campo: "partidaElectronica", etiqueta: "Partida registral SUNARP", tipo: "texto" },
  { campo: "coordenadaX", etiqueta: "Coordenada X (Este UTM)", tipo: "numero" },
  { campo: "coordenadaY", etiqueta: "Coordenada Y (Norte UTM)", tipo: "numero" },
  { campo: "areaTotal", etiqueta: "Área total del terreno (m²)", tipo: "numero" },
  { campo: "porFrente", etiqueta: "Lindero por el frente (m)", tipo: "numero" },
  { campo: "porDerecha", etiqueta: "Lindero por la derecha (m)", tipo: "numero" },
  { campo: "porIzquierda", etiqueta: "Lindero por la izquierda (m)", tipo: "numero" },
  { campo: "porFondo", etiqueta: "Lindero por el fondo (m)", tipo: "numero" },
  { campo: "observaciones", etiqueta: "Notas y observaciones", tipo: "texto" },
];

export const NOMBRES_CAMPOS = CAMPOS_FICHA.map((c) => c.campo);

/** Orden en que el asistente va pidiendo los datos que faltan. */
export const ORDEN_PREGUNTAS = [
  "nombres", "apellidoPaterno", "apellidoMaterno", "dniPostulante", "fechaNacimiento", "celular", "estadoCivil",
  "departamento", "provincia", "distrito", "centroPoblado", "barrioSector", "calle", "manzana", "lote",
  "partidaElectronica", "coordenadaX", "coordenadaY", "areaTotal", "porFrente", "porDerecha", "porIzquierda", "porFondo",
  "observaciones",
];

/** Casillas aún vacías y no omitidas, en el orden de las preguntas. */
export function camposPendientes(ficha: Record<string, unknown>, omitidos: string[]): string[] {
  return ORDEN_PREGUNTAS.filter((c) => {
    if (omitidos.includes(c)) return false;
    const v = ficha[c];
    return !(typeof v === "string" && v.trim());
  });
}

export function etiquetaCampo(campo: string): string {
  return CAMPOS_FICHA.find((c) => c.campo === campo)?.etiqueta || campo;
}

export type AccionAsistente = "ninguna" | "guardar" | "limpiar" | "consultar_dni";

export interface IntegranteAsistente {
  parentesco: string;
  nombres: string;
  apellidos: string;
  dni: string;
  fechaNacimiento: string;
}

export interface RespuestaAsistente {
  respuesta: string;
  cambios: { campo: string; valor: string }[];
  integrantes: IntegranteAsistente[];
  accion: AccionAsistente;
  avisos: string[];
  /** Casillas que el usuario dijo que no se llenarán */
  omitir: string[];
  /** Calculado en el servidor: lo que sigue faltando (etiquetas) */
  pendientes?: string[];
}

export interface TurnoAsistente {
  rol: "usuario" | "asistente";
  texto: string;
}

/** Esquema JSON estricto de la respuesta (sirve para Claude y para OpenAI). */
export const ESQUEMA_RESPUESTA = {
  type: "object",
  additionalProperties: false,
  required: ["respuesta", "cambios", "integrantes", "accion", "avisos", "omitir"],
  properties: {
    respuesta: { type: "string", description: "Respuesta breve y hablada para el usuario, en español." },
    cambios: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["campo", "valor"],
        properties: {
          campo: { type: "string", enum: NOMBRES_CAMPOS },
          valor: { type: "string" },
        },
      },
    },
    integrantes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["parentesco", "nombres", "apellidos", "dni", "fechaNacimiento"],
        properties: {
          parentesco: { type: "string", enum: PARENTESCOS },
          nombres: { type: "string" },
          apellidos: { type: "string" },
          dni: { type: "string" },
          fechaNacimiento: { type: "string" },
        },
      },
    },
    accion: { type: "string", enum: ["ninguna", "guardar", "limpiar", "consultar_dni"] },
    avisos: { type: "array", items: { type: "string" } },
    omitir: { type: "array", items: { type: "string", enum: NOMBRES_CAMPOS } },
  },
} as const;

const soloDigitos = (v: string) => v.replace(/\D/g, "");

/** Normaliza una fecha a DD/MM/AAAA. Devuelve "" si no es válida. */
export function normalizarFecha(v: string): string {
  const t = (v || "").trim();
  let d = "", m = "", a = "";
  const iso = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const lat = t.match(/^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{4})$/);
  if (iso) [, a, m, d] = iso;
  else if (lat) [, d, m, a] = lat;
  else if (/^\d{8}$/.test(t)) { d = t.slice(0, 2); m = t.slice(2, 4); a = t.slice(4); }
  else return "";
  const dn = Number(d), mn = Number(m), an = Number(a);
  if (mn < 1 || mn > 12 || dn < 1 || dn > 31 || an < 1900 || an > 2100) return "";
  return `${String(dn).padStart(2, "0")}/${String(mn).padStart(2, "0")}/${an}`;
}

/**
 * Revisa lo que devolvió la IA: solo casillas conocidas, formatos válidos y opciones existentes.
 * Lo que no pasa se convierte en aviso en vez de escribirse en la ficha.
 */
export function validarRespuesta(bruta: unknown): RespuestaAsistente {
  const r = (bruta && typeof bruta === "object" ? bruta : {}) as Partial<RespuestaAsistente>;
  const avisos: string[] = Array.isArray(r.avisos) ? r.avisos.filter((x) => typeof x === "string").slice(0, 8) : [];
  const cambios: RespuestaAsistente["cambios"] = [];

  for (const c of Array.isArray(r.cambios) ? r.cambios : []) {
    if (!c || typeof c.campo !== "string" || typeof c.valor !== "string") continue;
    const def = CAMPOS_FICHA.find((x) => x.campo === c.campo);
    if (!def) continue;
    let valor = c.valor.trim().slice(0, def.campo === "observaciones" ? 2000 : 200);
    if (def.tipo === "dni") {
      valor = soloDigitos(valor);
      if (valor && valor.length !== 8) { avisos.push(`El DNI "${c.valor}" no tiene 8 dígitos; no lo escribí.`); continue; }
    } else if (def.tipo === "fecha") {
      const f = normalizarFecha(valor);
      if (valor && !f) { avisos.push(`No entendí la fecha "${c.valor}"; escríbela como DD/MM/AAAA.`); continue; }
      valor = f;
    } else if (def.tipo === "celular") {
      valor = soloDigitos(valor);
      if (valor && valor.length !== 9) avisos.push(`El celular ${valor} no tiene 9 dígitos; revísalo.`);
    } else if (def.tipo === "numero") {
      valor = valor.replace(",", ".").replace(/[^\d.\-]/g, "");
    } else if (def.tipo === "opcion") {
      const op = def.opciones?.find((o) => o.toLowerCase() === valor.toLowerCase());
      if (!op) continue;
      valor = op;
    } else if (def.campo !== "observaciones") {
      valor = valor.toUpperCase();
    }
    cambios.push({ campo: def.campo, valor });
  }

  const integrantes: IntegranteAsistente[] = [];
  for (const i of Array.isArray(r.integrantes) ? r.integrantes.slice(0, 10) : []) {
    if (!i || typeof i !== "object") continue;
    const dni = soloDigitos(String(i.dni || ""));
    if (dni && dni.length !== 8) avisos.push(`El DNI ${dni} del integrante ${i.nombres || ""} no tiene 8 dígitos.`);
    integrantes.push({
      parentesco: PARENTESCOS.includes(i.parentesco) ? i.parentesco : PARENTESCOS[0],
      nombres: String(i.nombres || "").trim().toUpperCase().slice(0, 100),
      apellidos: String(i.apellidos || "").trim().toUpperCase().slice(0, 100),
      dni: dni.length === 8 ? dni : "",
      fechaNacimiento: normalizarFecha(String(i.fechaNacimiento || "")),
    });
  }

  const acciones: AccionAsistente[] = ["ninguna", "guardar", "limpiar", "consultar_dni"];
  return {
    respuesta: typeof r.respuesta === "string" && r.respuesta.trim() ? r.respuesta.trim().slice(0, 600) : "Listo.",
    cambios,
    integrantes,
    accion: acciones.includes(r.accion as AccionAsistente) ? (r.accion as AccionAsistente) : "ninguna",
    avisos,
    omitir: Array.isArray(r.omitir) ? r.omitir.filter((c) => typeof c === "string" && NOMBRES_CAMPOS.includes(c)) : [],
  };
}
