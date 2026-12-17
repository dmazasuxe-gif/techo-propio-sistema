"use client";

import React, { useEffect, useRef, useState } from "react";
import { Mic, Square, Send, X, Undo2, Volume2, VolumeX, Loader2, Sparkles, MessagesSquare } from "lucide-react";
import type { RespuestaAsistente, TurnoAsistente } from "@/lib/asistente-ficha";

interface Mensaje {
  id: number;
  rol: "usuario" | "asistente";
  texto: string;
  aplicados?: string[];
  avisos?: string[];
  pendientes?: string[];
  error?: boolean;
}

interface Props {
  /** Estado actual de la ficha, en el formato que entiende el asistente */
  ficha: Record<string, unknown>;
  /** Aplica la respuesta al formulario; devuelve la lista legible de lo que cambió */
  onRespuesta: (r: RespuestaAsistente) => Promise<string[]> | string[];
  onDeshacer: () => void;
  puedeDeshacer: boolean;
}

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
const CONV_LOCAL = "tp-asistente-conversacion";
const ahora = () => Date.now();

export default function AsistenteVozFicha({ ficha, onRespuesta, onDeshacer, puedeDeshacer }: Props) {
  const [abierto, setAbierto] = useState(false);
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [grabando, setGrabando] = useState(false);
  const [pensando, setPensando] = useState(false);
  const [texto, setTexto] = useState("");
  const [hablar, setHablar] = useState(true);
  const [segundos, setSegundos] = useState(0);
  const [conversacion, setConversacion] = useState(true);
  const [omitidos, setOmitidos] = useState<string[]>([]);
  const conversacionRef = useRef(true);
  const abiertoRef = useRef(false);
  const vadRef = useRef<{ fuente: MediaStreamAudioSourceNode; timer: ReturnType<typeof setInterval> } | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const descartarRef = useRef(false);
  const iniciarRef = useRef<() => void>(() => {});

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trozosRef = useRef<Blob[]>([]);
  const reconRef = useRef<SpeechRec | null>(null);
  const sinTranscriptorRef = useRef(false);
  const listaRef = useRef<HTMLDivElement>(null);
  const idRef = useRef(1);
  const fichaRef = useRef(ficha);
  const mensajesRef = useRef<Mensaje[]>([]);

  useEffect(() => { fichaRef.current = ficha; }, [ficha]);
  useEffect(() => { mensajesRef.current = mensajes; }, [mensajes]);
  useEffect(() => { conversacionRef.current = conversacion; }, [conversacion]);
  useEffect(() => { abiertoRef.current = abierto; }, [abierto]);

  useEffect(() => {
    const v = typeof window !== "undefined" ? localStorage.getItem(VOZ_LOCAL) : null;
    if (v === "0") Promise.resolve().then(() => setHablar(false));
    if (localStorage.getItem(CONV_LOCAL) === "0") Promise.resolve().then(() => setConversacion(false));
  }, []);

  useEffect(() => {
    listaRef.current?.scrollTo({ top: listaRef.current.scrollHeight, behavior: "smooth" });
  }, [mensajes, pensando]);

  useEffect(() => {
    if (!grabando) return;
    const t = setInterval(() => setSegundos((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [grabando]);

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    audioCtxRef.current?.close().catch(() => {});
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
  }, []);

  const omitidosRef = useRef<string[]>([]);
  const actualizarOmitidos = (lista: string[]) => { omitidosRef.current = lista; setOmitidos(lista); };

  const agregar = (m: Omit<Mensaje, "id">) => setMensajes((prev) => [...prev, { ...m, id: idRef.current++ }]);

  // En modo conversación vuelve a escuchar cuando termina de responder
  const escucharDeNuevo = () => {
    if (conversacionRef.current && abiertoRef.current) setTimeout(() => iniciarRef.current(), 250);
  };

  const decir = (frase: string, seguir: boolean) => {
    if (!hablar || typeof window === "undefined" || !window.speechSynthesis) {
      if (seguir) escucharDeNuevo();
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(frase);
    if (seguir) u.onend = escucharDeNuevo;
    u.lang = "es-PE";
    const voz = window.speechSynthesis.getVoices().find((v) => v.lang?.toLowerCase().startsWith("es"));
    if (voz) u.voice = voz;
    u.rate = 1.05;
    window.speechSynthesis.speak(u);
  };

  const enviar = async (dicho: string) => {
    const limpio = dicho.trim();
    if (!limpio) return;
    const historial: TurnoAsistente[] = mensajesRef.current
      .filter((m) => !m.error)
      .slice(-8)
      .map((m) => ({ rol: m.rol, texto: m.texto }));
    agregar({ rol: "usuario", texto: limpio });
    setPensando(true);
    try {
      const res = await fetch("/api/asistente-ficha", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texto: limpio, ficha: { ...fichaRef.current, omitidos: omitidosRef.current }, historial }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        agregar({ rol: "asistente", texto: data.error || "No pude procesar eso. Intenta de nuevo.", error: true });
        return;
      }
      const r = data as RespuestaAsistente;
      const aplicados = await onRespuesta(r);
      if (r.accion === "limpiar") actualizarOmitidos([]);
      else if (r.omitir?.length) actualizarOmitidos([...new Set([...omitidosRef.current, ...r.omitir])]);
      agregar({ rol: "asistente", texto: r.respuesta, aplicados, avisos: r.avisos, pendientes: r.accion === "guardar" ? [] : r.pendientes });
      // Tras guardar, la conversación termina; si no, sigue escuchando
      decir([...(r.avisos || []).slice(0, 2), r.respuesta].join(" "), r.accion !== "guardar");
    } catch {
      agregar({ rol: "asistente", texto: "Sin conexión con el asistente. Revisa tu internet.", error: true });
    } finally {
      setPensando(false);
    }
  };

  // ── Voz: graba y transcribe en el servidor; si no hay transcriptor, usa el del navegador ──
  const iniciarNavegador = () => {
    const rec = crearReconocedor();
    if (!rec) {
      agregar({ rol: "asistente", texto: "Este navegador no permite dictar. Escribe el dato abajo.", error: true });
      return;
    }
    rec.lang = "es-PE";
    rec.interimResults = false;
    rec.continuous = true;
    let acumulado = "";
    rec.onresult = (e) => {
      acumulado = Array.from(e.results).map((r) => r[0]?.transcript || "").join(" ");
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed") agregar({ rol: "asistente", texto: "Permite el uso del micrófono para dictar.", error: true });
    };
    rec.onend = () => {
      setGrabando(false);
      reconRef.current = null;
      if (acumulado.trim()) enviar(acumulado);
    };
    reconRef.current = rec;
    setSegundos(0);
    setGrabando(true);
    rec.start();
  };

  const iniciar = async () => {
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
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
    if (sinTranscriptorRef.current || !mime || !navigator.mediaDevices?.getUserMedia) {
      iniciarNavegador();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      streamRef.current = stream;
      const rec = new MediaRecorder(stream, { mimeType: mime });
      trozosRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) trozosRef.current.push(e.data); };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        const blob = new Blob(trozosRef.current, { type: mime.split(";")[0] });
        if (descartarRef.current) {
          // No habló: no se envía y la conversación se pausa
          descartarRef.current = false;
          agregar({ rol: "asistente", texto: "No te escuché. Toca el micrófono cuando quieras seguir.", error: true });
          return;
        }
        if (blob.size < 800) return;
        setPensando(true);
        try {
          const fd = new FormData();
          const ext = mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : "webm";
          fd.append("audio", new File([blob], `voz.${ext}`, { type: blob.type }));
          const res = await fetch("/api/asistente-ficha/transcribir", { method: "POST", body: fd });
          const data = await res.json().catch(() => ({}));
          if (res.status === 503) {
            sinTranscriptorRef.current = true;
            setPensando(false);
            agregar({ rol: "asistente", texto: "Toca el micrófono otra vez: usaré el dictado del navegador.", error: true });
            return;
          }
          if (!res.ok || !data.texto) {
            setPensando(false);
            agregar({ rol: "asistente", texto: data.error || "No te entendí. Vuelve a intentarlo.", error: true });
            return;
          }
          setPensando(false);
          await enviar(data.texto);
        } catch {
          setPensando(false);
          agregar({ rol: "asistente", texto: "Sin conexión con el asistente. Revisa tu internet.", error: true });
        }
      };
      recorderRef.current = rec;
      setSegundos(0);
      setGrabando(true);
      rec.start();
      vigilarSilencio(stream);
    } catch {
      agregar({ rol: "asistente", texto: "No pude usar el micrófono. Revisa el permiso del navegador.", error: true });
    }
  };

  // Detecta cuándo dejaste de hablar para enviar solo (1,6 s de silencio)
  const vigilarSilencio = (stream: MediaStream) => {
    try {
      const ctx = audioCtxRef.current;
      if (!ctx) return;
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
        if (ctx.state !== "running") return; // audio bloqueado: el usuario toca ■
        if (ahora() - inicio < 400) { base = Math.min(0.05, Math.max(base, rms)); return; }
        if (rms > Math.max(0.025, base * 2.2)) { hablo = true; ultimaVoz = ahora(); }
        const silencio = ahora() - ultimaVoz;
        if (hablo && silencio > 1600) detener();
        else if (!hablo && ahora() - inicio > 9000) { descartarRef.current = true; detener(); }
      }, 100);
      vadRef.current = { fuente, timer };
    } catch {
      /* sin detección: el usuario toca ■ */
    }
  };

  const pararVad = () => {
    if (!vadRef.current) return;
    clearInterval(vadRef.current.timer);
    try { vadRef.current.fuente.disconnect(); } catch { /* ya desconectada */ }
    vadRef.current = null;
  };

  const detener = () => {
    pararVad();
    setGrabando(false);
    if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop();
    recorderRef.current = null;
    reconRef.current?.stop();
  };

  // Corta solo a los 60 s para no mandar audios enormes
  useEffect(() => {
    if (grabando && segundos >= 60) Promise.resolve().then(detener);
  }, [grabando, segundos]);

  useEffect(() => { iniciarRef.current = () => { if (!recorderRef.current && !reconRef.current) iniciar(); }; });

  const toggleConversacion = () => {
    const v = !conversacion;
    setConversacion(v);
    localStorage.setItem(CONV_LOCAL, v ? "1" : "0");
  };

  const toggleHablar = () => {
    const v = !hablar;
    setHablar(v);
    localStorage.setItem(VOZ_LOCAL, v ? "1" : "0");
    if (!v) window.speechSynthesis?.cancel();
  };

  const ocupado = pensando;

  return (
    <>
      {/* Botón flotante */}
      {!abierto && (
        <button
          type="button"
          onClick={() => setAbierto(true)}
          className="fixed z-40 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] left-4 sm:left-auto sm:right-6 flex items-center gap-2 rounded-full bg-sky-600 hover:bg-sky-500 active:scale-95 text-white font-bold text-xs pl-3 pr-4 py-3 shadow-xl shadow-sky-900/40 transition"
          aria-label="Abrir asistente de voz"
        >
          <span className="grid place-items-center size-7 rounded-full bg-white/15"><Mic className="w-4 h-4" /></span>
          Dictar ficha
        </button>
      )}

      {abierto && (
        <div
          role="dialog"
          aria-label="Asistente de voz de la ficha"
          className="fixed z-50 inset-x-2 bottom-[calc(0.5rem+env(safe-area-inset-bottom))] sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[400px] max-h-[75vh] flex flex-col rounded-3xl bg-slate-950/95 backdrop-blur-xl border border-slate-700 shadow-2xl shadow-black/60 overflow-hidden"
        >
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-800">
            <div className="flex items-center gap-2 min-w-0">
              <span className="grid place-items-center size-8 rounded-xl bg-sky-500/15 text-sky-300 border border-sky-500/30"><Sparkles className="w-4 h-4" /></span>
              <div className="min-w-0">
                <p className="text-xs font-black text-white leading-tight">Asistente de la ficha</p>
                <p className="text-[10px] text-slate-400 leading-tight truncate">Dicta los datos y los coloco en su casilla</p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button type="button" onClick={toggleConversacion} className={`h-8 px-2 flex items-center gap-1 rounded-lg text-[10px] font-bold ${conversacion ? "text-sky-300 bg-sky-500/10" : "text-slate-500 hover:text-white hover:bg-slate-800"}`} title="Modo conversación: después de responder vuelve a escucharte sin tocar el botón" aria-pressed={conversacion}>
                <MessagesSquare className="w-3.5 h-3.5" /> {conversacion ? "Conversación" : "Manual"}
              </button>
              <button type="button" onClick={toggleHablar} className="size-8 grid place-items-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800" title={hablar ? "Silenciar respuestas" : "Leer respuestas en voz alta"} aria-label={hablar ? "Silenciar respuestas" : "Leer respuestas en voz alta"}>
                {hablar ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
              <button type="button" onClick={() => { abiertoRef.current = false; detener(); window.speechSynthesis?.cancel(); setAbierto(false); }} className="size-8 grid place-items-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800" aria-label="Cerrar asistente">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div ref={listaRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-3 min-h-[160px]">
            {mensajes.length === 0 && (
              <div className="text-[11px] text-slate-400 space-y-2">
                <p className="text-slate-300 font-semibold">Toca el micrófono y habla. Te iré pidiendo lo que falta, dato por dato. Por ejemplo:</p>
                <p className="rounded-xl bg-slate-900 border border-slate-800 p-2.5 italic">“Registra a Juan Carlos Pérez Soto, DNI 46027897, nació el 5 de marzo de 1980, casado, celular 987654321.”</p>
                <p className="rounded-xl bg-slate-900 border border-slate-800 p-2.5 italic">“Su esposa es María Quispe Huamán, DNI 45123456.” · “Manzana B lote 12.” · “Guarda la ficha.”</p>
                <p>Di “no tiene” o “pasa al siguiente” para saltar un dato. Revisa la ficha antes de guardar.</p>
                {omitidos.length > 0 && <p>Saltados: {omitidos.length}</p>}
              </div>
            )}
            {mensajes.map((m) => (
              <div key={m.id} className={m.rol === "usuario" ? "flex justify-end" : "flex justify-start"}>
                <div className={`max-w-[88%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${m.rol === "usuario" ? "bg-sky-600 text-white rounded-br-md" : m.error ? "bg-amber-500/10 border border-amber-500/30 text-amber-200 rounded-bl-md" : "bg-slate-800 text-slate-100 rounded-bl-md"}`}>
                  <p>{m.texto}</p>
                  {!!m.aplicados?.length && (
                    <ul className="mt-2 pt-2 border-t border-white/10 space-y-0.5 text-[10.5px] text-emerald-300">
                      {m.aplicados.map((a, i) => <li key={i}>✓ {a}</li>)}
                    </ul>
                  )}
                  {!!m.pendientes?.length && (
                    <p className="mt-2 text-[10.5px] text-slate-400">Falta: {m.pendientes.join(" · ")}</p>
                  )}
                  {!!m.avisos?.length && (
                    <ul className="mt-2 space-y-0.5 text-[10.5px] text-amber-300">
                      {m.avisos.map((a, i) => <li key={i}>⚠ {a}</li>)}
                    </ul>
                  )}
                </div>
              </div>
            ))}
            {pensando && (
              <div className="flex items-center gap-2 text-[11px] text-slate-400"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Pensando…</div>
            )}
          </div>

          <div className="border-t border-slate-800 p-3 space-y-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={grabando ? detener : iniciar}
                disabled={ocupado && !grabando}
                className={`shrink-0 size-12 grid place-items-center rounded-full text-white transition active:scale-95 disabled:opacity-50 ${grabando ? "bg-red-600 hover:bg-red-500 animate-pulse" : "bg-sky-600 hover:bg-sky-500"}`}
                aria-label={grabando ? "Detener y enviar" : "Hablar"}
              >
                {grabando ? <Square className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>
              <form
                className="flex-1 flex items-center gap-1.5"
                onSubmit={(e) => { e.preventDefault(); if (!ocupado) { enviar(texto); setTexto(""); } }}
              >
                <input
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  placeholder={grabando ? `Escuchando… ${segundos}s` : "O escribe aquí…"}
                  disabled={grabando}
                  className="flex-1 min-w-0 bg-slate-900 border border-slate-800 focus:border-sky-500 rounded-xl px-3 py-2.5 text-base sm:text-xs text-white focus:outline-none"
                />
                <button type="submit" disabled={!texto.trim() || ocupado} className="shrink-0 size-10 grid place-items-center rounded-xl bg-slate-800 text-sky-300 hover:bg-slate-700 disabled:opacity-40" aria-label="Enviar">
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
            {puedeDeshacer && (
              <button type="button" onClick={onDeshacer} className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400 hover:text-white">
                <Undo2 className="w-3.5 h-3.5" /> Deshacer lo último que llenó el asistente
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
