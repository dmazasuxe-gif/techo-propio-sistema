"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Mic, MicOff, PhoneOff, Keyboard, Send, Volume2, VolumeX } from "lucide-react";
import type { EstadoLlamada } from "./useLlamadaVoz";

/* Pantalla de llamada compartida: círculo animado según el estado, subtítulo con
   la última respuesta y botones de teclado, pausa y colgar. */

interface Props {
  titulo: string;
  estado: EstadoLlamada;
  respuesta: string;
  loQueDije: string;
  hablar: boolean;
  orbeRef: React.RefObject<HTMLButtonElement | null>;
  onOrbe: () => void;
  onPausa: () => void;
  onColgar: () => void;
  onHablar: () => void;
  onTexto: (t: string) => void;
  placeholder?: string;
  /** Texto mientras la IA trabaja (por defecto "Buscando…") */
  textoPensando?: string;
  /** Contenido extra bajo el subtítulo (datos, chips, documentos) */
  children?: React.ReactNode;
  /** Botón extra a la derecha de colgar (ej. Deshacer) */
  botonExtra?: React.ReactNode;
}

const TEXTO_ESTADO: Record<EstadoLlamada, string> = {
  escuchando: "Te escucho…",
  pensando: "Buscando…",
  hablando: "",
  pausa: "En pausa · toca el círculo para hablar",
};

export default function LlamadaPanel({
  titulo, estado, respuesta, loQueDije, hablar, orbeRef,
  onOrbe, onPausa, onColgar, onHablar, onTexto, placeholder = "Escribe aquí…", textoPensando, children, botonExtra,
}: Props) {
  const [teclado, setTeclado] = useState(false);
  const [texto, setTexto] = useState("");
  const etiqueta = estado === "pensando" && textoPensando ? textoPensando : TEXTO_ESTADO[estado];
  const [montado, setMontado] = useState(false);
  useEffect(() => { Promise.resolve().then(() => setMontado(true)); }, []);
  if (!montado) return null;

  // Se dibuja directamente en <body>: si quedara dentro de un contenedor con blur o
  // transform (como la barra superior), "fixed" se pegaría a ese contenedor y no a la pantalla.
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-sm pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
      className="relative w-full max-w-[400px] max-h-full flex flex-col rounded-[2rem] bg-gradient-to-b from-slate-900 to-slate-950 border border-slate-700/80 shadow-2xl shadow-black/60 overflow-hidden"
    >
      <style>{`
        @keyframes tp-respira { 0%,100% { transform: scale(0.96); } 50% { transform: scale(1.04); } }
        @keyframes tp-gira { to { transform: rotate(360deg); } }
        @keyframes tp-onda { 0% { transform: scale(1); opacity: .55; } 100% { transform: scale(1.7); opacity: 0; } }
        .tp-orbe { --nivel: 0; }
        .tp-orbe .tp-nucleo { transform: scale(calc(1 + var(--nivel) * 0.22)); transition: transform 90ms linear; }
        @media (prefers-reduced-motion: reduce) { .tp-orbe * { animation: none !important; transition: none !important; } }
      `}</style>

      <div className="flex items-center justify-between px-5 pt-4 shrink-0">
        <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
          <span className={`size-1.5 rounded-full ${estado === "pausa" ? "bg-slate-500" : "bg-emerald-400 animate-pulse"}`} />
          {titulo}
        </span>
        <button type="button" onClick={onHablar} className="size-8 grid place-items-center rounded-full text-slate-400 hover:text-white hover:bg-slate-800" aria-label={hablar ? "Silenciar respuestas habladas" : "Leer respuestas en voz alta"} title={hablar ? "Silenciar respuestas habladas" : "Leer respuestas en voz alta"}>
          {hablar ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
        </button>
      </div>

      <div className="flex flex-col items-center px-6 pt-2 pb-4 overflow-y-auto">
        <button
          ref={orbeRef}
          type="button"
          onClick={onOrbe}
          disabled={estado === "pensando"}
          className="tp-orbe relative size-32 sm:size-36 shrink-0 grid place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          aria-label={estado === "escuchando" ? "Terminé de hablar" : estado === "hablando" ? "Interrumpir y hablar" : "Hablar"}
        >
          {estado === "escuchando" && (
            <>
              <span className="absolute inset-3 rounded-full bg-sky-400/30" style={{ animation: "tp-onda 1.6s ease-out infinite" }} />
              <span className="absolute inset-3 rounded-full bg-sky-400/20" style={{ animation: "tp-onda 1.6s ease-out .8s infinite" }} />
            </>
          )}
          {estado === "pensando" && (
            <span className="absolute inset-1 rounded-full border-[3px] border-transparent border-t-sky-300 border-r-violet-400" style={{ animation: "tp-gira 0.9s linear infinite" }} />
          )}
          <span
            className={`tp-nucleo relative size-24 sm:size-28 rounded-full shadow-[0_0_60px_-10px] ${
              estado === "escuchando"
                ? "bg-[radial-gradient(circle_at_35%_30%,#7dd3fc,#0284c7_55%,#0c4a6e)] shadow-sky-400/70"
                : estado === "pensando"
                ? "bg-[radial-gradient(circle_at_35%_30%,#c4b5fd,#6366f1_55%,#312e81)] shadow-indigo-400/60"
                : estado === "hablando"
                ? "bg-[radial-gradient(circle_at_35%_30%,#6ee7b7,#059669_55%,#064e3b)] shadow-emerald-400/60"
                : "bg-[radial-gradient(circle_at_35%_30%,#64748b,#334155_55%,#0f172a)] shadow-slate-500/30"
            }`}
            style={estado === "hablando" || estado === "pausa" ? { animation: `tp-respira ${estado === "hablando" ? "1.1s" : "3.2s"} ease-in-out infinite` } : undefined}
          >
            <span className="absolute inset-0 grid place-items-center text-white/90">
              {estado === "pausa" ? <Mic className="w-8 h-8" /> : null}
            </span>
          </span>
        </button>

        {etiqueta && <p className="mt-3 text-[11px] font-semibold text-sky-300/90">{etiqueta}</p>}

        <p className="mt-3 text-center text-[15px] leading-snug font-semibold text-white min-h-[2.5rem] whitespace-pre-line" aria-live="polite">
          {respuesta}
        </p>
        {loQueDije && <p className="mt-2 text-center text-[11px] text-slate-500 line-clamp-2">Tú: “{loQueDije}”</p>}

        {children}

        {teclado && (
          <form
            className="mt-3 w-full flex items-center gap-1.5"
            onSubmit={(e) => { e.preventDefault(); if (texto.trim() && estado !== "pensando") { onTexto(texto); setTexto(""); } }}
          >
            <input
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder={placeholder}
              autoFocus
              className="flex-1 min-w-0 bg-slate-950 border border-slate-700 focus:border-sky-500 rounded-full px-4 py-2.5 text-base sm:text-xs text-white focus:outline-none"
            />
            <button type="submit" disabled={!texto.trim() || estado === "pensando"} className="shrink-0 size-10 grid place-items-center rounded-full bg-sky-600 text-white disabled:opacity-40" aria-label="Enviar">
              <Send className="w-4 h-4" />
            </button>
          </form>
        )}
      </div>

      <div className="flex items-center justify-center gap-5 px-6 pb-5 pt-1 shrink-0">
        <button type="button" onClick={() => setTeclado((v) => !v)} className={`size-12 grid place-items-center rounded-full border transition ${teclado ? "bg-slate-700 border-slate-600 text-white" : "bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white"}`} aria-label="Escribir en vez de hablar" title="Escribir">
          <Keyboard className="w-5 h-5" />
        </button>
        <button type="button" onClick={onPausa} disabled={estado === "pensando"} className={`size-12 grid place-items-center rounded-full border transition disabled:opacity-40 ${estado === "pausa" ? "bg-slate-800/80 border-slate-700 text-slate-300" : "bg-white text-slate-900 border-white"}`} aria-label={estado === "pausa" ? "Reanudar" : "Pausar"} title={estado === "pausa" ? "Reanudar" : "Pausar"}>
          {estado === "pausa" ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
        </button>
        <button type="button" onClick={() => { setTeclado(false); onColgar(); }} className="size-14 grid place-items-center rounded-full bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-900/40 active:scale-95 transition" aria-label="Terminar" title="Terminar">
          <PhoneOff className="w-6 h-6" />
        </button>
        {botonExtra}
      </div>
    </div>
    </div>,
    document.body
  );
}
