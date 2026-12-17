"use client";

import React, { useEffect, useRef, useState } from "react";
import { Mic, Undo2 } from "lucide-react";
import type { RespuestaAsistente, TurnoAsistente } from "@/lib/asistente-ficha";
import { useLlamadaVoz } from "./voz/useLlamadaVoz";
import LlamadaPanel from "./voz/LlamadaPanel";

/* Asistente de voz de la Ficha de Registro, en forma de LLAMADA:
   tocas "Dictar ficha", te escucha, llena la ficha, te pide el dato que falta y vuelve a escucharte. */

interface Props {
  /** Estado actual de la ficha, en el formato que entiende el asistente */
  ficha: Record<string, unknown>;
  /** Aplica la respuesta al formulario; devuelve la lista legible de lo que cambió */
  onRespuesta: (r: RespuestaAsistente) => Promise<string[]> | string[];
  onDeshacer: () => void;
  puedeDeshacer: boolean;
}

export default function AsistenteVozFicha({ ficha, onRespuesta, onDeshacer, puedeDeshacer }: Props) {
  const [respuesta, setRespuesta] = useState("Hola. Dime los datos de la persona y los voy anotando.");
  const [aplicados, setAplicados] = useState<string[]>([]);
  const [avisos, setAvisos] = useState<string[]>([]);
  const [pendientes, setPendientes] = useState<string[]>([]);

  const fichaRef = useRef(ficha);
  const historialRef = useRef<TurnoAsistente[]>([]);
  const omitidosRef = useRef<string[]>([]);
  useEffect(() => { fichaRef.current = ficha; }, [ficha]);

  const llamada = useLlamadaVoz({
    alFallo: (mensaje) => { setRespuesta(mensaje); setAplicados([]); setAvisos([]); },
    alTexto: async (texto) => {
      const res = await fetch("/api/asistente-ficha", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          texto,
          ficha: { ...fichaRef.current, omitidos: omitidosRef.current },
          historial: historialRef.current.slice(-8),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setRespuesta(data.error || "No pude procesar eso. Intenta de nuevo.");
        setAplicados([]);
        setAvisos([]);
        return null;
      }
      const r = data as RespuestaAsistente;
      const hechos = await onRespuesta(r);
      historialRef.current = [...historialRef.current, { rol: "usuario" as const, texto }, { rol: "asistente" as const, texto: r.respuesta }].slice(-12);
      if (r.accion === "limpiar") omitidosRef.current = [];
      else if (r.omitir?.length) omitidosRef.current = [...new Set([...omitidosRef.current, ...r.omitir])];
      setRespuesta(r.respuesta);
      setAplicados(hechos);
      setAvisos(r.avisos || []);
      setPendientes(r.accion === "guardar" ? [] : r.pendientes || []);
      // Tras guardar la llamada se pausa; si no, sigue la conversación
      return { frase: [...(r.avisos || []).slice(0, 2), r.respuesta].join(" "), seguir: r.accion !== "guardar" };
    },
  });

  if (!llamada.abierto) {
    return (
      <button
        type="button"
        onClick={llamada.abrir}
        className="fixed z-40 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] left-4 sm:left-auto sm:right-6 flex items-center gap-2 rounded-full bg-sky-600 hover:bg-sky-500 active:scale-95 text-white font-bold text-xs pl-3 pr-4 py-3 shadow-xl shadow-sky-900/40 transition"
        aria-label="Dictar ficha por voz"
      >
        <span className="grid place-items-center size-7 rounded-full bg-white/15"><Mic className="w-4 h-4" /></span>
        Dictar ficha
      </button>
    );
  }

  return (
    <LlamadaPanel
      titulo="Asistente de la ficha"
      estado={llamada.estado}
      respuesta={respuesta}
      loQueDije={llamada.loQueDije}
      hablar={llamada.hablar}
      orbeRef={llamada.orbeRef}
      onOrbe={llamada.tocarOrbe}
      onPausa={llamada.pausar}
      onColgar={llamada.colgar}
      onHablar={llamada.toggleHablar}
      onTexto={llamada.enviarTexto}
      placeholder="Escribe el dato…"
      textoPensando="Anotando…"
      botonExtra={
        <button type="button" onClick={onDeshacer} disabled={!puedeDeshacer} className="size-12 grid place-items-center rounded-full bg-slate-800/80 border border-slate-700 text-slate-300 hover:text-white disabled:opacity-30 transition" aria-label="Deshacer lo último" title="Deshacer lo último que llenó">
          <Undo2 className="w-5 h-5" />
        </button>
      }
    >
      {(aplicados.length > 0 || avisos.length > 0 || pendientes.length > 0) && (
        <div className="mt-3 w-full space-y-1.5">
          {aplicados.length > 0 && <p className="text-[11px] text-emerald-300 text-center line-clamp-2">✓ {aplicados.join(" · ")}</p>}
          {avisos.map((a, i) => <p key={i} className="text-[11px] text-amber-300 text-center">⚠ {a}</p>)}
          {pendientes.length > 0 && (
            <div className="flex flex-wrap justify-center gap-1 pt-0.5">
              <span className="text-[10px] text-slate-500 self-center">Falta:</span>
              {pendientes.map((p) => (
                <span key={p} className="text-[10px] font-semibold text-slate-300 bg-slate-800/80 border border-slate-700 rounded-full px-2 py-0.5">{p}</span>
              ))}
            </div>
          )}
        </div>
      )}
    </LlamadaPanel>
  );
}
