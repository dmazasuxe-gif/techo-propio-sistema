"use client";

import React, { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Keyboard, Send, Undo2, Volume2, VolumeX } from "lucide-react";
import type { RespuestaAsistente, TurnoAsistente } from "@/lib/asistente-ficha";

/* Asistente de voz de la Ficha de Registro, en forma de LLAMADA:
   tocas "Dictar ficha", te escucha, detecta cuando terminas de hablar, llena la ficha,
   te responde en voz alta pidiendo el dato que falta y vuelve a escucharte. */

interface Props {
  /** Estado actual de la ficha, en el formato que entiende el asistente */
  ficha: Record<string, unknown>;
  /** Aplica la respuesta al formulario; devuelve la lista legible de lo que cambió */
  onRespuesta: (r: RespuestaAsistente) => Promise<string[]> | string[];
  onDeshacer: () => void;
  puedeDeshacer: boolean;
}

type Estado = "escuchando" | "pensando" | "hablando" | "pausa";

type SpeechRec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function crearReconocedor(): SpeechRec | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
  const C = w.SpeechRecognition || w.webkitSpeechRecognition;
  return C ? new C() : null;
}

function tipoAudio(): string {
  if (typeof MediaRecorder === "undefined") return "";
  for (const t of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"]) {
    if (MediaRecorder.isTypeSupported?.(t)) return t;
  }
  return "";
}

const VOZ_LOCAL = "tp-asistente-voz";
const ahora = () => Date.now();

const TEXTO_ESTADO: Record<Estado, string> = {
  escuchando: "Te escucho…",
  pensando: "Anotando…",
  hablando: "",
  pausa: "En pausa · toca el círculo para hablar",
};

export default function AsistenteVozFicha({ ficha, onRespuesta, onDeshacer, puedeDeshacer }: Props) {
  const [abierto, setAbierto] = useState(false);
  const [estado, setEstado] = useState<Estado>("pausa");
  const [respuesta, setRespuesta] = useState("Hola. Dime los datos de la persona y los voy anotando.");
  const [loQueDije, setLoQueDije] = useState("");
  const [aplicados, setAplicados] = useState<string[]>([]);
  const [avisos, setAvisos] = useState<string[]>([]);
  const [pendientes, setPendientes] = useState<string[]>([]);
  const [hablar, setHablar] = useState(true);
  const [teclado, setTeclado] = useState(false);
  const [texto, setTexto] = useState("");

  const abiertoRef = useRef(false);
  const hablarRef = useRef(true);
  const estadoRef = useRef<Estado>("pausa");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trozosRef = useRef<Blob[]>([]);
  const reconRef = useRef<SpeechRec | null>(null);
  const sinTranscriptorRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const vadRef = useRef<{ fuente: MediaStreamAudioSourceNode; timer: ReturnType<typeof setInterval> } | null>(null);
  const descartarRef = useRef(false);
  const orbeRef = useRef<HTMLButtonElement>(null);
  const fichaRef = useRef(ficha);
  const historialRef = useRef<TurnoAsistente[]>([]);
  const omitidosRef = useRef<string[]>([]);
  const escucharRef = useRef<() => void>(() => {});

  useEffect(() => { fichaRef.current = ficha; }, [ficha]);
  useEffect(() => { hablarRef.current = hablar; }, [hablar]);

  useEffect(() => {
    if (localStorage.getItem(VOZ_LOCAL) === "0") Promise.resolve().then(() => setHablar(false));
  }, []);

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    audioCtxRef.current?.close().catch(() => {});
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
  }, []);

  const cambiarEstado = (e: Estado) => { estadoRef.current = e; setEstado(e); };

  // Nivel del micrófono → tamaño del círculo (sin re-render)
  const nivel = (v: number) => orbeRef.current?.style.setProperty("--nivel", String(Math.min(1, v * 9)));

  // ── Respuesta hablada ──────────────────────────────────────────────────────
  const seguirEscuchando = () => {
    if (abiertoRef.current) setTimeout(() => escucharRef.current(), 250);
  };

  const decir = (frase: string, seguir: boolean) => {
    const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
    if (!hablarRef.current || !synth) {
      if (seguir) seguirEscuchando(); else cambiarEstado("pausa");
      return;
    }
    synth.cancel();
    const u = new SpeechSynthesisUtterance(frase);
    u.lang = "es-PE";
    const voz = synth.getVoices().find((v) => v.lang?.toLowerCase().startsWith("es"));
    if (voz) u.voice = voz;
    u.rate = 1.05;
    u.onend = () => {
      if (estadoRef.current !== "hablando") return; // interrumpido
      if (seguir) seguirEscuchando(); else cambiarEstado("pausa");
    };
    cambiarEstado("hablando");
    synth.speak(u);
  };

  const fallo = (mensaje: string) => {
    setRespuesta(mensaje);
    setAplicados([]);
    setAvisos([]);
    cambiarEstado("pausa");
  };

  // ── Envío a la IA ──────────────────────────────────────────────────────────
  const enviar = async (dicho: string) => {
    const limpio = dicho.trim();
    if (!limpio) { cambiarEstado("pausa"); return; }
    setLoQueDije(limpio);
    cambiarEstado("pensando");
    try {
      const res = await fetch("/api/asistente-ficha", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          texto: limpio,
          ficha: { ...fichaRef.current, omitidos: omitidosRef.current },
          historial: historialRef.current.slice(-8),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { fallo(data.error || "No pude procesar eso. Intenta de nuevo."); return; }
      const r = data as RespuestaAsistente;
      const hechos = await onRespuesta(r);
      historialRef.current = [...historialRef.current, { rol: "usuario" as const, texto: limpio }, { rol: "asistente" as const, texto: r.respuesta }].slice(-12);
      if (r.accion === "limpiar") omitidosRef.current = [];
      else if (r.omitir?.length) omitidosRef.current = [...new Set([...omitidosRef.current, ...r.omitir])];
      setRespuesta(r.respuesta);
      setAplicados(hechos);
      setAvisos(r.avisos || []);
      setPendientes(r.accion === "guardar" ? [] : r.pendientes || []);
      // Tras guardar la llamada se pausa; si no, sigue la conversación
      decir([...(r.avisos || []).slice(0, 2), r.respuesta].join(" "), r.accion !== "guardar");
    } catch {
      fallo("Sin conexión con el asistente. Revisa tu internet.");
    }
  };

  // ── Detección de silencio ──────────────────────────────────────────────────
  const pararVad = () => {
    nivel(0);
    if (!vadRef.current) return;
    clearInterval(vadRef.current.timer);
    try { vadRef.current.fuente.disconnect(); } catch { /* ya desconectada */ }
    vadRef.current = null;
  };

  const detener = () => {
    pararVad();
    if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop();
    recorderRef.current = null;
    reconRef.current?.stop();
  };

  const vigilarSilencio = (stream: MediaStream) => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    try {
      const an = ctx.createAnalyser();
      an.fftSize = 1024;
      const fuente = ctx.createMediaStreamSource(stream);
      fuente.connect(an);
      const buf = new Uint8Array(an.fftSize);
      let hablo = false;
      let ultimaVoz = ahora();
      const inicio = ahora();
      let base = 0.01;
      const timer = setInterval(() => {
        an.getByteTimeDomainData(buf);
        let suma = 0;
        for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; suma += v * v; }
        const rms = Math.sqrt(suma / buf.length);
        nivel(rms);
        if (ctx.state !== "running") return; // audio bloqueado: se detiene tocando el círculo
        if (ahora() - inicio < 400) { base = Math.min(0.05, Math.max(base, rms)); return; }
        if (rms > Math.max(0.025, base * 2.2)) { hablo = true; ultimaVoz = ahora(); }
        if (hablo && ahora() - ultimaVoz > 1600) detener();
        else if (!hablo && ahora() - inicio > 9000) { descartarRef.current = true; detener(); }
        else if (ahora() - inicio > 60000) detener();
      }, 100);
      vadRef.current = { fuente, timer };
    } catch {
      /* sin detección: se detiene tocando el círculo */
    }
  };

  // ── Escuchar ───────────────────────────────────────────────────────────────
  const escucharNavegador = () => {
    const rec = crearReconocedor();
    if (!rec) { fallo("Este navegador no permite dictar. Usa el teclado."); setTeclado(true); return; }
    rec.lang = "es-PE";
    rec.interimResults = false;
    rec.continuous = false;
    let acumulado = "";
    rec.onresult = (e) => { acumulado = Array.from(e.results).map((r) => r[0]?.transcript || "").join(" "); };
    rec.onerror = (e) => { if (e.error === "not-allowed") fallo("Permite el uso del micrófono para dictar."); };
    rec.onend = () => {
      reconRef.current = null;
      if (acumulado.trim()) enviar(acumulado);
      else if (estadoRef.current === "escuchando") cambiarEstado("pausa");
    };
    reconRef.current = rec;
    cambiarEstado("escuchando");
    rec.start();
  };

  const abriendoMicRef = useRef(false);
  const escuchar = async () => {
    if (recorderRef.current || reconRef.current || abriendoMicRef.current) return;
    if (estadoRef.current === "hablando") cambiarEstado("pausa");
    window.speechSynthesis?.cancel();
    // Un solo AudioContext, creado en el primer toque (iPhone no deja activarlo sin toque)
    try {
      if (!audioCtxRef.current) {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioCtxRef.current = new AC();
      }
      if (audioCtxRef.current.state === "suspended") audioCtxRef.current.resume().catch(() => {});
    } catch { /* sin detección de silencio */ }

    descartarRef.current = false;
    const mime = tipoAudio();
    if (sinTranscriptorRef.current || !mime || !navigator.mediaDevices?.getUserMedia) { escucharNavegador(); return; }
    abriendoMicRef.current = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).finally(() => { abriendoMicRef.current = false; });
      if (!abiertoRef.current) { stream.getTracks().forEach((t) => t.stop()); return; }
      streamRef.current = stream;
      const rec = new MediaRecorder(stream, { mimeType: mime });
      trozosRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) trozosRef.current.push(e.data); };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (!abiertoRef.current) return;
        if (descartarRef.current) { descartarRef.current = false; cambiarEstado("pausa"); return; } // no habló
        const blob = new Blob(trozosRef.current, { type: mime.split(";")[0] });
        if (blob.size < 800) { cambiarEstado("pausa"); return; }
        cambiarEstado("pensando");
        try {
          const fd = new FormData();
          const ext = mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : "webm";
          fd.append("audio", new File([blob], `voz.${ext}`, { type: blob.type }));
          const res = await fetch("/api/asistente-ficha/transcribir", { method: "POST", body: fd });
          const data = await res.json().catch(() => ({}));
          if (res.status === 503) { sinTranscriptorRef.current = true; fallo("Toca el círculo otra vez: usaré el dictado del navegador."); return; }
          if (!res.ok || !data.texto) { fallo(data.error || "No te entendí. Toca el círculo y repítelo."); return; }
          await enviar(data.texto);
        } catch {
          fallo("Sin conexión con el asistente. Revisa tu internet.");
        }
      };
      recorderRef.current = rec;
      cambiarEstado("escuchando");
      rec.start();
      vigilarSilencio(stream);
    } catch {
      fallo("No pude usar el micrófono. Revisa el permiso del navegador.");
    }
  };

  useEffect(() => { escucharRef.current = escuchar; });

  // ── Controles ──────────────────────────────────────────────────────────────
  const abrir = () => {
    abiertoRef.current = true;
    setAbierto(true);
    escuchar(); // el toque del botón permite usar el micrófono enseguida
  };

  const colgar = () => {
    abiertoRef.current = false;
    cambiarEstado("pausa");
    detener();
    window.speechSynthesis?.cancel();
    setAbierto(false);
    setTeclado(false);
  };

  const tocarOrbe = () => {
    if (estado === "escuchando") detener(); // ya terminé de hablar
    else if (estado === "hablando") { cambiarEstado("pausa"); window.speechSynthesis?.cancel(); escuchar(); } // interrumpir
    else if (estado === "pausa") escuchar();
  };

  const pausar = () => {
    if (estado === "escuchando") { descartarRef.current = true; detener(); cambiarEstado("pausa"); }
    else if (estado === "hablando") { cambiarEstado("pausa"); window.speechSynthesis?.cancel(); }
    else if (estado === "pausa") escuchar();
  };

  const toggleHablar = () => {
    const v = !hablar;
    setHablar(v);
    hablarRef.current = v;
    localStorage.setItem(VOZ_LOCAL, v ? "1" : "0");
    if (!v && estado === "hablando") { cambiarEstado("pausa"); window.speechSynthesis?.cancel(); seguirEscuchando(); }
  };

  const etiquetaEstado = estado === "hablando" ? "" : TEXTO_ESTADO[estado];

  return (
    <>
      {!abierto && (
        <button
          type="button"
          onClick={abrir}
          className="fixed z-40 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] left-4 sm:left-auto sm:right-6 flex items-center gap-2 rounded-full bg-sky-600 hover:bg-sky-500 active:scale-95 text-white font-bold text-xs pl-3 pr-4 py-3 shadow-xl shadow-sky-900/40 transition"
          aria-label="Dictar ficha por voz"
        >
          <span className="grid place-items-center size-7 rounded-full bg-white/15"><Mic className="w-4 h-4" /></span>
          Dictar ficha
        </button>
      )}

      {abierto && (
        <div
          role="dialog"
          aria-label="Llamada con el asistente de la ficha"
          className="fixed z-50 inset-x-2 bottom-[calc(0.5rem+env(safe-area-inset-bottom))] sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[380px] rounded-[2rem] bg-gradient-to-b from-slate-900/95 to-slate-950/95 backdrop-blur-xl border border-slate-700/80 shadow-2xl shadow-black/60 overflow-hidden"
        >
          <style>{`
            @keyframes tp-respira { 0%,100% { transform: scale(0.96); } 50% { transform: scale(1.04); } }
            @keyframes tp-gira { to { transform: rotate(360deg); } }
            @keyframes tp-onda { 0% { transform: scale(1); opacity: .55; } 100% { transform: scale(1.7); opacity: 0; } }
            .tp-orbe { --nivel: 0; }
            .tp-orbe .tp-nucleo { transform: scale(calc(1 + var(--nivel) * 0.22)); transition: transform 90ms linear; }
            @media (prefers-reduced-motion: reduce) { .tp-orbe * { animation: none !important; transition: none !important; } }
          `}</style>

          <div className="flex items-center justify-between px-5 pt-4">
            <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <span className={`size-1.5 rounded-full ${estado === "pausa" ? "bg-slate-500" : "bg-emerald-400 animate-pulse"}`} />
              Asistente de la ficha
            </span>
            <button type="button" onClick={toggleHablar} className="size-8 grid place-items-center rounded-full text-slate-400 hover:text-white hover:bg-slate-800" aria-label={hablar ? "Silenciar mi voz" : "Activar mi voz"} title={hablar ? "Silenciar respuestas habladas" : "Leer respuestas en voz alta"}>
              {hablar ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          </div>

          {/* Círculo de la llamada */}
          <div className="flex flex-col items-center px-6 pt-2 pb-4">
            <button
              ref={orbeRef}
              type="button"
              onClick={tocarOrbe}
              disabled={estado === "pensando"}
              className="tp-orbe relative size-36 sm:size-40 grid place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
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
                className={`tp-nucleo relative size-28 sm:size-32 rounded-full shadow-[0_0_60px_-10px] ${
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

            {etiquetaEstado && <p className="mt-3 text-[11px] font-semibold text-sky-300/90">{etiquetaEstado}</p>}

            {/* Lo que dijo el asistente: grande, como subtítulo de llamada */}
            <p className="mt-3 text-center text-[15px] leading-snug font-semibold text-white min-h-[2.5rem]" aria-live="polite">
              {respuesta}
            </p>
            {loQueDije && (
              <p className="mt-2 text-center text-[11px] text-slate-500 line-clamp-2">Tú: “{loQueDije}”</p>
            )}

            {(aplicados.length > 0 || avisos.length > 0 || pendientes.length > 0) && (
              <div className="mt-3 w-full space-y-1.5">
                {aplicados.length > 0 && (
                  <p className="text-[11px] text-emerald-300 text-center line-clamp-2">✓ {aplicados.join(" · ")}</p>
                )}
                {avisos.map((a, i) => (
                  <p key={i} className="text-[11px] text-amber-300 text-center">⚠ {a}</p>
                ))}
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

            {teclado && (
              <form
                className="mt-3 w-full flex items-center gap-1.5"
                onSubmit={(e) => { e.preventDefault(); if (texto.trim() && estado !== "pensando") { detener(); enviar(texto); setTexto(""); } }}
              >
                <input
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  placeholder="Escribe el dato…"
                  autoFocus
                  className="flex-1 min-w-0 bg-slate-950 border border-slate-700 focus:border-sky-500 rounded-full px-4 py-2.5 text-base sm:text-xs text-white focus:outline-none"
                />
                <button type="submit" disabled={!texto.trim() || estado === "pensando"} className="shrink-0 size-10 grid place-items-center rounded-full bg-sky-600 text-white disabled:opacity-40" aria-label="Enviar">
                  <Send className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>

          {/* Controles de llamada */}
          <div className="flex items-center justify-center gap-5 px-6 pb-5">
            <button type="button" onClick={() => setTeclado((v) => !v)} className={`size-12 grid place-items-center rounded-full border transition ${teclado ? "bg-slate-700 border-slate-600 text-white" : "bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white"}`} aria-label="Escribir en vez de hablar" title="Escribir">
              <Keyboard className="w-5 h-5" />
            </button>
            <button type="button" onClick={pausar} disabled={estado === "pensando"} className={`size-12 grid place-items-center rounded-full border transition disabled:opacity-40 ${estado === "pausa" ? "bg-slate-800/80 border-slate-700 text-slate-300" : "bg-white text-slate-900 border-white"}`} aria-label={estado === "pausa" ? "Reanudar" : "Pausar"} title={estado === "pausa" ? "Reanudar" : "Pausar"}>
              {estado === "pausa" ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
            </button>
            <button type="button" onClick={colgar} className="size-14 grid place-items-center rounded-full bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-900/40 active:scale-95 transition" aria-label="Terminar" title="Terminar">
              <PhoneOff className="w-6 h-6" />
            </button>
            <button type="button" onClick={onDeshacer} disabled={!puedeDeshacer} className="size-12 grid place-items-center rounded-full bg-slate-800/80 border border-slate-700 text-slate-300 hover:text-white disabled:opacity-30 transition" aria-label="Deshacer lo último" title="Deshacer lo último que llenó">
              <Undo2 className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
