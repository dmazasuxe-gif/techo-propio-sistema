"use client";

import React, { useMemo, useState } from "react";
import { FileText, Hourglass, MapPin, Search, UserRound } from "lucide-react";
import type { Beneficiario } from "../types";
import { datoNotas } from "@/lib/notas";

interface Props {
  beneficiarios: Beneficiario[];
  onOpen: (id: string) => void;
}

interface Resumen {
  avance: number | null;
  planosSubidos: number;
  planosTotal: number;
}

function resumen(b: Beneficiario): Resumen {
  const tareas = datoNotas<{ avancePct?: number }[]>(b.notas, "cronogramaObra") || [];
  const avance = tareas.length ? Math.round(tareas.reduce((s, t) => s + (Number(t.avancePct) || 0), 0) / tareas.length) : null;
  const planos = datoNotas<{ fileUrl?: string }[]>(b.notas, "planosIngenieria") || [];
  return { avance, planosSubidos: planos.filter((p) => p.fileUrl).length, planosTotal: planos.length };
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export default function ExpedienteTecnicoGrid({ beneficiarios, onOpen }: Props) {
  const [q, setQ] = useState("");

  const lista = useMemo(() => {
    const t = norm(q.trim());
    return beneficiarios
      .filter((b) => !t || norm(`${b.postulante} ${b.dniPostulante} ${b.centroPoblado || ""} ${b.distrito} ${b.id}`).includes(t))
      .map((b) => ({ b, r: resumen(b) }));
  }, [beneficiarios, q]);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      <div className="flex flex-col gap-3 rounded-[28px] border border-slate-800 bg-slate-900 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <h2 className="text-[22px] font-medium tracking-[-0.02em] text-white">Expedientes técnicos</h2>
          <p className="text-[14px] text-slate-400">Elige un beneficiario para ver su presupuesto, cronograma de obra y planos.</p>
        </div>
        <label className="relative block w-full sm:w-80">
          <span className="sr-only">Buscar beneficiario</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Nombre, DNI o centro poblado"
            className="min-h-11 w-full rounded-full border border-slate-800 bg-slate-950 pl-10 pr-4 text-[15px] text-white outline-none placeholder:text-slate-600 focus:border-sky-400"
          />
        </label>
      </div>

      {lista.length === 0 ? (
        <p className="rounded-[24px] border border-slate-800 bg-slate-900 p-8 text-center text-[15px] text-slate-400">
          {beneficiarios.length === 0 ? "Aún no hay beneficiarios registrados." : "Ningún beneficiario coincide con la búsqueda."}
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {lista.map(({ b, r }) => (
            <li key={b.id}>
              <button
                type="button"
                onClick={() => onOpen(b.id)}
                className="group flex h-full w-full flex-col gap-4 rounded-[24px] border border-slate-800 bg-slate-900 p-5 text-left transition-colors hover:border-slate-600 hover:bg-white/[0.03] active:scale-[0.99]"
              >
                <div className="flex items-start gap-3">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-slate-200">
                    <UserRound className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[16px] font-medium text-white">{b.postulante || "Sin nombre"}</p>
                    <p className="truncate text-[13px] tabular-nums text-slate-500">DNI {b.dniPostulante || "—"} · {b.id}</p>
                  </div>
                </div>
                <p className="flex items-center gap-1.5 truncate text-[13px] text-slate-400">
                  <MapPin className="size-3.5 shrink-0" />
                  {[b.centroPoblado || b.distrito, b.manzana ? `Mz ${b.manzana}` : "", b.lote ? `Lt ${b.lote}` : ""].filter(Boolean).join(" · ") || "Sin ubicación"}
                </p>
                <div className="mt-auto grid grid-cols-2 gap-2 text-[12px]">
                  <span className="flex items-center gap-1.5 rounded-2xl bg-white/[0.04] px-3 py-2 text-slate-300">
                    <Hourglass className="size-3.5 text-sky-400" />
                    {r.avance === null ? "Obra sin iniciar" : `Obra ${r.avance}%`}
                  </span>
                  <span className="flex items-center gap-1.5 rounded-2xl bg-white/[0.04] px-3 py-2 text-slate-300">
                    <FileText className="size-3.5 text-sky-400" />
                    {r.planosSubidos ? `${r.planosSubidos} ${r.planosSubidos === 1 ? "plano" : "planos"}` : "Sin planos"}
                  </span>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
