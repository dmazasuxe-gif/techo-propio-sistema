import { supabaseAdmin as supabase } from "./supabase-admin";
import { textoNotas } from "./notas";
import { leerFactura } from "./factura";
import { getFechaEntregaContador, type ConfigContabilidad } from "./contabilidad";
import type { Beneficiario, DocumentoAdjunto, DocumentoContable, MaestroObra } from "@/app/types";

/* Herramientas de SOLO LECTURA del agente del sistema ("Preguntar al sistema").
   Ninguna escribe ni borra. Las URLs de los archivos nunca se entregan a la IA:
   el agente pide "mostrar" un documento por su id y el servidor arma el enlace. */

const camel = (s: string) => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
function aCamel<T>(fila: Record<string, unknown>): T {
  const o: Record<string, unknown> = {};
  for (const k of Object.keys(fila)) o[camel(k)] = fila[k];
  return o as T;
}

export const normal = (v: unknown) =>
  String(v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();

const nombreCompleto = (b: Beneficiario) =>
  (b.postulante || `${b.nombres || ""} ${b.apellidoPaterno || ""} ${b.apellidoMaterno || ""}`).trim();

export interface DocumentoParaMostrar {
  beneficiarioId: string;
  beneficiario: string;
  id: string;
  tipo: string;
  nombre: string;
  url: string;
}

export interface TarjetaFicha {
  titulo: string;
  campos: { etiqueta: string; valor: string }[];
}

/** Lo que el agente deja preparado para la pantalla (además de su respuesta hablada) */
export interface Salida {
  tarjeta?: TarjetaFicha;
  documentos: DocumentoParaMostrar[];
  abrir?: DocumentoParaMostrar;
}

/** URL que el navegador puede abrir (los enlaces viejos de Telegram pasan por el proxy) */
export function urlVisible(url: string): string {
  const tg = url.match(/api\.telegram\.org\/file\/bot[^/]+\/(.+)/);
  return tg ? `/api/file-proxy?path=${encodeURIComponent(tg[1])}` : url;
}

const urlValida = (u?: string) => !!u && u !== "[URL_DE_LA_IMAGEN]" && !u.includes("placehold.co") && !u.startsWith("blob:");

// ── Definición de herramientas (JSON Schema, sirve para Claude y OpenAI) ─────
export const HERRAMIENTAS = [
  {
    name: "resumen_general",
    description: "Totales del sistema: cantidad de beneficiarios (por estado del expediente, departamento y programa), maestros de obra y facturas. Úsala para preguntas de 'cuántos' generales.",
    input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
  },
  {
    name: "buscar_beneficiarios",
    description: "Busca y cuenta beneficiarios con filtros. Devuelve el total y hasta 25 resultados (id, nombre, DNI, ubicación, estado). Todos los filtros son opcionales; usa \"\" para no filtrar.",
    input_schema: {
      type: "object",
      properties: {
        texto: { type: "string", description: "Parte del nombre, apellido o DNI" },
        departamento: { type: "string" },
        provincia: { type: "string" },
        distrito: { type: "string" },
        estado: { type: "string", description: "Estado del expediente, ej. Elegible, Inscrito, En Revisión" },
        programa: { type: "string", description: "Ej. CSP o AVN" },
      },
      required: ["texto", "departamento", "provincia", "distrito", "estado", "programa"],
      additionalProperties: false,
    },
  },
  {
    name: "ficha_beneficiario",
    description: "Todos los datos de UN beneficiario: nombre completo, DNI, fecha de nacimiento, celular, estado civil, ubicación (departamento, provincia, distrito, dirección, manzana, lote, coordenadas), partida registral, N° de licencia de construcción, N° de conformidad de obra, área y linderos, carga familiar, estado del expediente, programa, maestro asignado, avance de obra, observaciones y la lista de documentos adjuntos. Busca por id de expediente, DNI o nombre.",
    input_schema: {
      type: "object",
      properties: { buscar: { type: "string", description: "Id de expediente, DNI o nombre de la persona" } },
      required: ["buscar"],
      additionalProperties: false,
    },
  },
  {
    name: "documentos_beneficiario",
    description: "Lista los documentos y archivos adjuntos de un beneficiario (DNI, copia literal, autoavalúo, fotos del predio, otros), con su id.",
    input_schema: {
      type: "object",
      properties: { buscar: { type: "string", description: "Id de expediente, DNI o nombre de la persona" } },
      required: ["buscar"],
      additionalProperties: false,
    },
  },
  {
    name: "mostrar_documento",
    description: "Abre en la pantalla del usuario un documento de un beneficiario. Úsala cuando el usuario pida ver o abrir un documento concreto. Necesita el id del beneficiario y el id del documento (de documentos_beneficiario).",
    input_schema: {
      type: "object",
      properties: { beneficiario_id: { type: "string" }, documento_id: { type: "string" } },
      required: ["beneficiario_id", "documento_id"],
      additionalProperties: false,
    },
  },
  {
    name: "maestros_de_obra",
    description: "Lista los maestros de obra (nombre, DNI, celular, especialidad, tarifa) y a qué beneficiarios están asignados. Filtro opcional por nombre o DNI (\"\" para todos).",
    input_schema: {
      type: "object",
      properties: { texto: { type: "string" } },
      required: ["texto"],
      additionalProperties: false,
    },
  },
  {
    name: "avance_de_obras",
    description: "Avance de construcción: viviendas por etapa y porcentaje de avance, con maestro asignado. Filtro opcional por departamento o distrito (\"\" para todos).",
    input_schema: {
      type: "object",
      properties: { lugar: { type: "string" } },
      required: ["lugar"],
      additionalProperties: false,
    },
  },
  {
    name: "contabilidad",
    description: "Facturas y comprobantes: cantidad y monto total (por mes YYYY-MM si se indica), y cuáles faltan entregar al contador con su fecha límite.",
    input_schema: {
      type: "object",
      properties: {
        mes: { type: "string", description: "YYYY-MM o \"\" para todos" },
        solo_pendientes: { type: "boolean", description: "true para listar solo las que faltan entregar al contador" },
      },
      required: ["mes", "solo_pendientes"],
      additionalProperties: false,
    },
  },
] as const;

// ── Ejecución ────────────────────────────────────────────────────────────────
export function crearEjecutor() {
  const salida: Salida = { documentos: [] };
  let cacheBen: Beneficiario[] | null = null;

  const beneficiarios = async () => {
    if (cacheBen) return cacheBen;
    const { data, error } = await supabase.from("beneficiarios").select("*");
    if (error) throw new Error("No se pudo leer beneficiarios");
    cacheBen = (data || []).map((f) => aCamel<Beneficiario>(f));
    return cacheBen;
  };

  /** Encuentra beneficiarios por id, DNI o nombre (todas las palabras deben coincidir) */
  const encontrar = async (buscar: string) => {
    const lista = await beneficiarios();
    const q = normal(buscar);
    if (!q) return [];
    const exacto = lista.filter((b) => normal(b.id) === q || b.dniPostulante === q.replace(/\D/g, "") && q.replace(/\D/g, "").length === 8);
    if (exacto.length) return exacto;
    const palabras = q.split(" ").filter((p) => p.length > 1);
    return lista.filter((b) => {
      const n = normal(`${nombreCompleto(b)} ${b.dniPostulante || ""}`);
      return palabras.every((p) => n.includes(p));
    });
  };

  const breve = (b: Beneficiario) => ({
    id: b.id,
    nombre: nombreCompleto(b),
    dni: b.dniPostulante || "",
    departamento: b.departamento || "",
    distrito: b.distrito || "",
    estado: b.estado || "",
  });

  const unico = async (buscar: string): Promise<{ b?: Beneficiario; error?: unknown }> => {
    const r = await encontrar(buscar);
    if (!r.length) return { error: { error: `No encontré a nadie con "${buscar}".` } };
    if (r.length > 1) return { error: { varios: r.slice(0, 10).map(breve), nota: "Hay varias coincidencias; pregunta al usuario cuál." } };
    return { b: r[0] };
  };

  const docsDe = (b: Beneficiario) =>
    (b.documentos || []).map((d: DocumentoAdjunto) => ({ id: d.id, tipo: d.tipo, nombre: d.nombre, fecha: d.fecha, disponible: urlValida(d.url) }));

  const preparaDocs = (b: Beneficiario) => {
    for (const d of b.documentos || []) {
      if (!urlValida(d.url) || salida.documentos.some((x) => x.id === d.id)) continue;
      salida.documentos.push({ beneficiarioId: b.id, beneficiario: nombreCompleto(b), id: d.id, tipo: d.tipo, nombre: d.nombre, url: urlVisible(d.url!) });
    }
  };

  const ejecutar = async (nombre: string, input: Record<string, unknown>): Promise<unknown> => {
    const s = (k: string) => (typeof input[k] === "string" ? (input[k] as string).trim() : "");

    switch (nombre) {
      case "resumen_general": {
        const lista = await beneficiarios();
        const contar = (f: (b: Beneficiario) => string) =>
          lista.reduce<Record<string, number>>((acc, b) => { const k = f(b) || "(sin dato)"; acc[k] = (acc[k] || 0) + 1; return acc; }, {});
        const [{ count: maestros }, { data: facturas }] = await Promise.all([
          supabase.from("maestros").select("id", { count: "exact", head: true }),
          supabase.from("documentos_contables").select("monto,estado"),
        ]);
        return {
          beneficiarios: lista.length,
          por_estado: contar((b) => b.estado),
          por_departamento: contar((b) => b.departamento),
          por_programa: contar((b) => b.programa || ""),
          maestros_de_obra: maestros ?? 0,
          facturas: (facturas || []).length,
          facturas_monto_total: Math.round((facturas || []).reduce((t, f) => t + (Number(f.monto) || 0), 0) * 100) / 100,
          facturas_entregadas_al_contador: (facturas || []).filter((f) => f.estado === "Entregado al Contador").length,
        };
      }

      case "buscar_beneficiarios": {
        let lista = await beneficiarios();
        const texto = s("texto");
        if (texto) {
          const palabras = normal(texto).split(" ").filter(Boolean);
          lista = lista.filter((b) => { const n = normal(`${nombreCompleto(b)} ${b.dniPostulante || ""} ${b.id}`); return palabras.every((p) => n.includes(p)); });
        }
        for (const campo of ["departamento", "provincia", "distrito", "programa"] as const) {
          const v = normal(s(campo));
          if (v) lista = lista.filter((b) => normal(b[campo]).includes(v));
        }
        const estado = normal(s("estado"));
        if (estado) lista = lista.filter((b) => normal(b.estado).includes(estado.replace(/^EXPEDIENTE /, "")));
        return { total: lista.length, resultados: lista.slice(0, 25).map(breve), nota: lista.length > 25 ? "Solo se muestran 25." : undefined };
      }

      case "ficha_beneficiario": {
        const { b, error } = await unico(s("buscar"));
        if (!b) return error;
        const carga = (b.cargaFamiliar || []).map((c) => ({ parentesco: c.parentesco, nombre: `${c.nombres} ${c.apellidos}`.trim(), dni: c.dni, nacimiento: c.fechaNacimiento }));
        const datos = {
          id_expediente: b.id,
          nombre_completo: nombreCompleto(b),
          dni: b.dniPostulante,
          fecha_nacimiento: b.fechaNacimiento,
          celular: b.celular,
          estado_civil: b.estadoCivil,
          estado_expediente: b.estado,
          grupo: b.expediente,
          programa: b.programa,
          departamento: b.departamento,
          provincia: b.provincia,
          distrito: b.distrito,
          centro_poblado: b.centroPoblado,
          barrio_sector: b.barrioSector,
          direccion: b.direccion,
          calle: b.calle,
          manzana: b.manzana,
          lote: b.lote,
          partida_registral: b.partidaElectronica,
          coordenadas_utm: b.coordenadaX || b.coordenadaY ? `${b.coordenadaX || "-"} E, ${b.coordenadaY || "-"} N` : "",
          licencia_construccion: b.licenciaConstruccion,
          conformidad_obra: b.conformidadObra,
          area_total_m2: b.areaTotal,
          linderos_m: [b.porFrente, b.porDerecha, b.porIzquierda, b.porFondo].some(Boolean)
            ? `frente ${b.porFrente || "-"}, derecha ${b.porDerecha || "-"}, izquierda ${b.porIzquierda || "-"}, fondo ${b.porFondo || "-"}`
            : "",
          maestro_asignado: b.maestroAsignadoNombre,
          etapa_obra: b.etapaVivienda,
          avance_obra_pct: b.avanceViviendaPct,
          carga_familiar: carga,
          observaciones: textoNotas(b.notas).slice(0, 800),
          documentos: docsDe(b),
        };
        const etiquetas: [string, unknown][] = [
          ["Expediente", b.id], ["Nombre", datos.nombre_completo], ["DNI", b.dniPostulante], ["Nacimiento", b.fechaNacimiento],
          ["Celular", b.celular], ["Estado", b.estado], ["Ubicación", [b.distrito, b.provincia, b.departamento].filter(Boolean).join(", ")],
          ["Dirección", b.direccion], ["Partida", b.partidaElectronica], ["Licencia", b.licenciaConstruccion],
          ["Conformidad", b.conformidadObra], ["Maestro", b.maestroAsignadoNombre],
          ["Avance", b.avanceViviendaPct != null ? `${b.avanceViviendaPct}% ${b.etapaVivienda || ""}`.trim() : ""],
          ["Carga familiar", carga.map((c) => `${c.parentesco}: ${c.nombre}`).join("; ")],
        ];
        salida.tarjeta = {
          titulo: datos.nombre_completo || b.id,
          campos: etiquetas.filter(([, v]) => v !== undefined && v !== null && String(v).trim()).map(([etiqueta, v]) => ({ etiqueta, valor: String(v) })),
        };
        preparaDocs(b);
        return datos;
      }

      case "documentos_beneficiario": {
        const { b, error } = await unico(s("buscar"));
        if (!b) return error;
        preparaDocs(b);
        const docs = docsDe(b);
        return { beneficiario_id: b.id, beneficiario: nombreCompleto(b), total: docs.length, documentos: docs };
      }

      case "mostrar_documento": {
        const lista = await beneficiarios();
        const b = lista.find((x) => x.id === s("beneficiario_id"));
        const d = b?.documentos?.find((x) => x.id === s("documento_id"));
        if (!b || !d) return { error: "No encontré ese documento. Lista primero los documentos." };
        if (!urlValida(d.url)) return { error: `El archivo "${d.nombre}" no está disponible; hay que volver a subirlo.` };
        salida.abrir = { beneficiarioId: b.id, beneficiario: nombreCompleto(b), id: d.id, tipo: d.tipo, nombre: d.nombre, url: urlVisible(d.url!) };
        preparaDocs(b);
        return { ok: true, abierto: `${d.tipo} (${d.nombre}) de ${nombreCompleto(b)}` };
      }

      case "maestros_de_obra": {
        const { data, error } = await supabase.from("maestros").select("*");
        if (error) return { error: "No se pudo leer maestros." };
        let lista = (data || []).map((f) => aCamel<MaestroObra>(f));
        const t = normal(s("texto"));
        if (t) lista = lista.filter((m) => normal(`${m.nombre} ${m.dni}`).includes(t));
        const bens = await beneficiarios();
        return {
          total: lista.length,
          maestros: lista.slice(0, 40).map((m) => ({
            nombre: m.nombre, dni: m.dni, celular: m.celular, especialidad: m.especialidad, tarifa_vivienda: m.tarifaVivienda,
            beneficiarios_asignados: bens.filter((b) => b.maestroAsignadoId === m.id).map((b) => nombreCompleto(b)),
          })),
        };
      }

      case "avance_de_obras": {
        let lista = await beneficiarios();
        const lugar = normal(s("lugar"));
        if (lugar) lista = lista.filter((b) => normal(`${b.departamento} ${b.provincia} ${b.distrito}`).includes(lugar));
        const conObra = lista.filter((b) => b.etapaVivienda || b.avanceViviendaPct || b.maestroAsignadoNombre);
        const porEtapa = conObra.reduce<Record<string, number>>((acc, b) => { const k = b.etapaVivienda || "(sin etapa)"; acc[k] = (acc[k] || 0) + 1; return acc; }, {});
        return {
          viviendas_con_obra: conObra.length,
          por_etapa: porEtapa,
          detalle: conObra.slice(0, 30).map((b) => ({ nombre: nombreCompleto(b), distrito: b.distrito, etapa: b.etapaVivienda, avance_pct: b.avanceViviendaPct, maestro: b.maestroAsignadoNombre })),
        };
      }

      case "contabilidad": {
        const [{ data, error }, { data: cfgFila }] = await Promise.all([
          supabase.from("documentos_contables").select("*"),
          supabase.from("presupuesto_master").select("partidas").eq("id", "config_contabilidad").maybeSingle(),
        ]);
        if (error) return { error: "No se pudo leer la contabilidad." };
        const cfg = (cfgFila?.partidas as ConfigContabilidad | undefined) || null;
        let docs = (data || []).map((f) => aCamel<DocumentoContable>(f));
        const mes = s("mes");
        if (/^\d{4}-\d{2}$/.test(mes)) docs = docs.filter((d) => (d.fecha || "").startsWith(mes));
        const filas = docs.map((d) => {
          const e = getFechaEntregaContador(d, cfg);
          const t = leerFactura(d.concepto);
          return { tipo: d.tipoDocumento, numero: t.nro, emisor: d.emisor, ruc: d.ruc, fecha: d.fecha, monto: d.monto, moneda: t.moneda, entrega: e.estadoAlerta, fecha_limite: e.fechaLimite };
        });
        const pendientes = filas.filter((f) => f.entrega !== "entregado");
        return {
          comprobantes: filas.length,
          monto_total: Math.round(filas.reduce((t, f) => t + (Number(f.monto) || 0), 0) * 100) / 100,
          dia_entrega_contador: cfg?.diaEntrega ?? null,
          pendientes_de_entrega: pendientes.length,
          lista: (input.solo_pendientes ? pendientes : filas).slice(0, 30),
        };
      }
    }
    return { error: `Herramienta desconocida: ${nombre}` };
  };

  return { ejecutar, salida };
}
