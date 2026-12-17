// Reglas de entrega de facturas al contador (las usan la pantalla y el aviso diario del servidor).
import type { DocumentoContable } from "@/app/types";

/** Fecha de hoy en Perú (UTC-5) como fecha local a medianoche; sirve en el servidor (UTC) y en el navegador. */
export function hoyPeru(): Date {
  const p = new Date(Date.now() - 5 * 3600 * 1000);
  return new Date(p.getUTCFullYear(), p.getUTCMonth(), p.getUTCDate());
}

/** Día fijo de cada mes para entregar las facturas al contador */
export interface ConfigContabilidad { diaEntrega: number | null; diasAviso: number }

export function parseFechaDoc(fecha?: string): Date | null {
  if (!fecha) return null;
  const parts = fecha.includes("-") ? fecha.split("-") : fecha.split("/");
  let d: Date;
  if (parts.length === 3) {
    d = parts[0].length === 4
      ? new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
      : new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
  } else d = new Date(fecha);
  return isNaN(d.getTime()) ? null : d;
}

export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Primera fecha con el día de entrega (ej. todos los 20) a partir de "desde". Meses cortos: último día. */
export function proximaEntrega(desde: Date, dia: number): Date {
  const d = new Date(desde.getFullYear(), desde.getMonth(), 1);
  for (let i = 0; i < 3; i++) {
    const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const cand = new Date(d.getFullYear(), d.getMonth(), Math.min(dia, ultimo));
    if (cand >= new Date(desde.getFullYear(), desde.getMonth(), desde.getDate())) return cand;
    d.setMonth(d.getMonth() + 1);
  }
  return d;
}

// Calcula la fecha límite de entrega al contador (25 días por defecto)
export function getFechaEntregaContador(doc: DocumentoContable, cfg?: ConfigContabilidad | null, hoyBase?: Date): {
  fechaLimite: string;
  diasRestantes: number;
  esEntregado: boolean;
  estadoAlerta: "entregado" | "vencido" | "vence_hoy" | "proximo" | "al_dia";
} {
  const esEntregado = doc.estado === "Entregado al Contador";

  // Buscar si tiene fecha guardada en el concepto [ENTREGA_CONTADOR: YYYY-MM-DD]
  let fechaLimite = "";
  const match = (doc.concepto || "").match(/\[ENTREGA_CONTADOR:\s*([0-9-]+)\]/);
  if (cfg?.diaEntrega) {
    // día fijo de cada mes: la primera fecha de entrega desde que se emitió la factura
    fechaLimite = ymd(proximaEntrega(parseFechaDoc(doc.fecha) || hoyBase || new Date(), cfg.diaEntrega));
  } else if (match && match[1]) {
    fechaLimite = match[1];
  } else if (doc.fecha) {
    try {
      const parts = doc.fecha.includes("-") ? doc.fecha.split("-") : doc.fecha.split("/");
      let d: Date;
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        } else {
          d = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
        }
      } else {
        d = new Date(doc.fecha);
      }
      if (!isNaN(d.getTime())) {
        d.setDate(d.getDate() + 25);
        fechaLimite = d.toISOString().split("T")[0];
      }
    } catch {
      fechaLimite = "";
    }
  }

  if (!fechaLimite) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + 25);
    fechaLimite = fallback.toISOString().split("T")[0];
  }

  const hoy = hoyBase ? new Date(hoyBase) : new Date();
  hoy.setHours(0, 0, 0, 0);

  const limiteDate = new Date(fechaLimite + "T00:00:00");
  const diffTime = limiteDate.getTime() - hoy.getTime();
  const diasRestantes = Math.round(diffTime / (1000 * 60 * 60 * 24));

  let estadoAlerta: "entregado" | "vencido" | "vence_hoy" | "proximo" | "al_dia" = "al_dia";
  if (esEntregado) {
    estadoAlerta = "entregado";
  } else if (diasRestantes < 0) {
    estadoAlerta = "vencido";
  } else if (diasRestantes === 0) {
    estadoAlerta = "vence_hoy";
  } else if (diasRestantes <= Math.max(cfg?.diasAviso ?? 5, 1)) {
    estadoAlerta = "proximo";
  } else {
    estadoAlerta = "al_dia";
  }

  return { fechaLimite, diasRestantes, esEntregado, estadoAlerta };
}

