"use client";

import { useEffect, useRef, useState } from "react";

/* Motor de "llamada" por voz compartido por los asistentes del sistema:
   escucha con el micrófono, detecta cuándo dejas de hablar, convierte la voz en texto
   (servidor, o el dictado del navegador si no hay transcriptor), entrega el texto,
   lee la respuesta en voz alta y vuelve a escuchar. */

export type EstadoLlamada = "escuchando" | "pensando" | "hablando" | "pausa";

export interface ResultadoTurno {
  /** Lo que se lee en voz alta */
  frase: string;
  /** true: después de hablar vuelve a escuchar */
  seguir: boolean;
}

interface Opciones {
  /** Recibe lo que dijo o escribió el usuario; devuelve qué decir (o null si ya mostró un error) */
  alTexto: (texto: string) => Promise<ResultadoTurno | null>;
  /** Muestra un problema (micrófono, conexión) */
  alFallo: (mensaje: string) => void;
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
const ahora = () => Date.now();

export function useLlamadaVoz({ alTexto, alFallo }: Opciones) {
  const [abierto, setAbierto] = useState(false);
  const [estado, setEstado] = useState<EstadoLlamada>("pausa");
  const [hablar, setHablar] = useState(true);
  const [loQueDije, setLoQueDije] = useState("");

  const abiertoRef = useRef(false);
  const hablarRef = useRef(true);
  const estadoRef = useRef<EstadoLlamada>("pausa");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trozosRef = useRef<Blob[]>([]);
  const reconRef = useRef<SpeechRec | null>(null);
  const sinTranscriptorRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const vadRef = useRef<{ fuente: MediaStreamAudioSourceNode; timer: ReturnType<typeof setInterval> } | null>(null);
  const descartarRef = useRef(false);
  const abriendoMicRef = useRef(false);
  const orbeRef = useRef<HTMLButtonElement>(null);
  const escucharRef = useRef<() => void>(() => {});
  const alTextoRef = useRef(alTexto);
  /** Solo se vuelve a escuchar solo si la última pregunta fue hablada y el micrófono funciona */
  const porVozRef = useRef(true);
  const alFalloRef = useRef(alFallo);

  useEffect(() => { alTextoRef.current = alTexto; alFalloRef.current = alFallo; });
  useEffect(() => { hablarRef.current = hablar; }, [hablar]);
  useEffect(() => {
    if (localStorage.getItem(VOZ_LOCAL) === "0") Promise.resolve().then(() => setHablar(false));
  }, []);
  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    audioCtxRef.current?.close().catch(() => {});
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
  }, []);

  const cambiarEstado = (e: EstadoLlamada) => { estadoRef.current = e; setEstado(e); };
  const nivel = (v: number) => orbeRef.current?.style.setProperty("--nivel", String(Math.min(1, v * 9)));

  const fallo = (mensaje: string) => { alFalloRef.current(mensaje); cambiarEstado("pausa"); };

  // ── Hablar ─────────────────────────────────────────────────────────────────
  const seguirEscuchando = () => {
    if (abiertoRef.current && porVozRef.current) setTimeout(() => escucharRef.current(), 250);
    else cambiarEstado("pausa");
  };

  const decir = (frase: string, seguir: boolean) => {
    const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
    if (!hablarRef.current || !synth || !frase.trim()) {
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

  // ── Turno: texto → respuesta ───────────────────────────────────────────────
  const procesar = async (dicho: string) => {
    const limpio = dicho.trim();
    if (!limpio) { cambiarEstado("pausa"); return; }
    setLoQueDije(limpio);
    cambiarEstado("pensando");
    try {
      const r = await alTextoRef.current(limpio);
      if (!abiertoRef.current) return;
      if (!r) { cambiarEstado("pausa"); return; }
      decir(r.frase, r.seguir);
    } catch {
      fallo("Sin conexión con el asistente. Revisa tu internet.");
    }
  };

  // ── Silencio ───────────────────────────────────────────────────────────────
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
    if (!rec) { fallo("Este navegador no permite dictar. Usa el teclado."); return; }
    rec.lang = "es-PE";
    rec.interimResults = false;
    rec.continuous = false;
    let acumulado = "";
    rec.onresult = (e) => { acumulado = Array.from(e.results).map((r) => r[0]?.transcript || "").join(" "); };
    rec.onerror = (e) => { if (e.error === "not-allowed") fallo("Permite el uso del micrófono para dictar."); };
    rec.onend = () => {
      reconRef.current = null;
      if (acumulado.trim()) procesar(acumulado);
      else if (estadoRef.current === "escuchando") cambiarEstado("pausa");
    };
    reconRef.current = rec;
    porVozRef.current = true;
    cambiarEstado("escuchando");
    rec.start();
  };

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
      const stream = await navigator.mediaDevices
        .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
        .finally(() => { abriendoMicRef.current = false; });
      if (!abiertoRef.current) { stream.getTracks().forEach((t) => t.stop()); return; }
      streamRef.current = stream;
      const rec = new MediaRecorder(stream, { mimeType: mime });
      trozosRef.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) trozosRef.current.push(e.data); };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (!abiertoRef.current) return;
        if (descartarRef.current) { // no habló (o escribió en vez de hablar)
          descartarRef.current = false;
          if (estadoRef.current === "escuchando") cambiarEstado("pausa");
          return;
        }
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
          await procesar(data.texto);
        } catch {
          fallo("Sin conexión con el asistente. Revisa tu internet.");
        }
      };
      recorderRef.current = rec;
      porVozRef.current = true;
      cambiarEstado("escuchando");
      rec.start();
      vigilarSilencio(stream);
    } catch {
      porVozRef.current = false;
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
  };

  const tocarOrbe = () => {
    if (estadoRef.current === "escuchando") detener(); // ya terminé de hablar
    else if (estadoRef.current === "hablando") { cambiarEstado("pausa"); window.speechSynthesis?.cancel(); escuchar(); }
    else if (estadoRef.current === "pausa") escuchar();
  };

  const pausar = () => {
    if (estadoRef.current === "escuchando") { descartarRef.current = true; detener(); cambiarEstado("pausa"); }
    else if (estadoRef.current === "hablando") { cambiarEstado("pausa"); window.speechSynthesis?.cancel(); }
    else if (estadoRef.current === "pausa") escuchar();
  };

  const toggleHablar = () => {
    const v = !hablarRef.current;
    setHablar(v);
    hablarRef.current = v;
    localStorage.setItem(VOZ_LOCAL, v ? "1" : "0");
    if (!v && estadoRef.current === "hablando") { cambiarEstado("pausa"); window.speechSynthesis?.cancel(); seguirEscuchando(); }
  };

  /** Envía un texto escrito como si lo hubiera dicho */
  const enviarTexto = (texto: string) => {
    if (estadoRef.current === "pensando") return;
    if (estadoRef.current === "escuchando") { descartarRef.current = true; detener(); }
    porVozRef.current = false; // escribió: la respuesta se lee pero no se abre el micrófono solo
    procesar(texto);
  };

  return { abierto, estado, hablar, loQueDije, orbeRef, abrir, colgar, tocarOrbe, pausar, toggleHablar, enviarTexto };
}
