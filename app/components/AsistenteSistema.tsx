"use client";

import React, { useRef, useState } from "react";
import { Sparkles, FileText, Image as ImageIcon } from "lucide-react";
import { useLlamadaVoz } from "./voz/useLlamadaVoz";
import LlamadaPanel from "./voz/LlamadaPanel";
import VisorDocumento from "./voz/VisorDocumento";

/* "Preguntar al sistema": agente por voz que consulta (solo lectura) beneficiarios,
   maestros, obras, contabilidad y documentos, y abre documentos a pantalla completa. */

interface Documento { beneficiarioId: string; beneficiario: string; id: string; tipo: string; nombre: string; url: string }
interface Tarjeta { titulo: string; campos: { etiqueta: string; valor: string }[] }
interface Turno { rol: "usuario" | "asistente"; texto: string }

const esImagen = (n: string) => /\.(jpe?g|png|webp|gif|heic|heif|bmp)(\?|#|$)/i.test(n);

export default function AsistenteSistema() {
  const [respuesta, setRespuesta] = useState("Hola. Pregúntame lo que necesites del sistema: beneficiarios, maestros, obras, facturas o documentos.");
  const [tarjeta, setTarjeta] = useState<Tarjeta | null>(null);
  const [documentos, setDocumentos] = useState<Documento[]>([]);
  const [visor, setVisor] = useState<Documento | null>(null);
  const historialRef = useRef<Turno[]>([]);

  const llamada = useLlamadaVoz({
    alFallo: (m) => setRespuesta(m),
    alTexto: async (texto) => {
      const res = await fetch("/api/agente-sistema", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texto, historial: historialRef.current.slice(-8) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setRespuesta(data.error || "No pude responder eso. Intenta de nuevo."); return null; }
      historialRef.current = [...historialRef.current, { rol: "usuario" as const, texto }, { rol: "asistente" as const, texto: data.respuesta }].slice(-12);
      setRespuesta(data.respuesta);
      if (data.tarjeta) setTarjeta(data.tarjeta);
      setDocumentos(Array.isArray(data.documentos) ? data.documentos : []);
      if (data.abrir) {
        setVisor(data.abrir);
        // Con el documento en pantalla no se sigue escuchando hasta cerrarlo
        return { frase: data.respuesta, seguir: false };
      }
      return { frase: data.respuesta, seguir: true };
    },
  });

  return (
    <>
      <button
        type="button"
        onClick={() => (llamada.abierto ? llamada.colgar() : llamada.abrir())}
        className={`flex min-h-10 shrink-0 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium transition-colors active:scale-95 ${llamada.abierto ? "bg-sky-500 text-white" : "bg-sky-500/15 text-sky-200 hover:bg-sky-500/25 hover:text-white"}`}
        title="Preguntar al sistema por voz"
        aria-label="Preguntar al sistema por voz"
      >
        <Sparkles className="size-4" />
        <span className="hidden sm:inline">Preguntar</span>
      </button>

      {llamada.abierto && (
        <LlamadaPanel
          titulo="Asistente del sistema"
          estado={llamada.estado}
          respuesta={respuesta}
          loQueDije={llamada.loQueDije}
          hablar={llamada.hablar}
          orbeRef={llamada.orbeRef}
          onOrbe={llamada.tocarOrbe}
          onPausa={llamada.pausar}
          onColgar={() => { llamada.colgar(); setTarjeta(null); setDocumentos([]); historialRef.current = []; }}
          onHablar={llamada.toggleHablar}
          onTexto={llamada.enviarTexto}
          placeholder="Escribe tu pregunta…"
        >
          {tarjeta && (
            <div className="mt-3 w-full rounded-2xl bg-slate-900/80 border border-slate-800 p-3">
              <p className="text-[12px] font-black text-white mb-1.5 truncate">{tarjeta.titulo}</p>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[11px]">
                {tarjeta.campos.map((c) => (
                  <React.Fragment key={c.etiqueta}>
                    <dt className="text-slate-500">{c.etiqueta}</dt>
                    <dd className="text-slate-200 font-semibold break-words select-text">{c.valor}</dd>
                  </React.Fragment>
                ))}
              </dl>
            </div>
          )}
          {documentos.length > 0 && (
            <div className="mt-3 w-full">
              <p className="text-[10px] text-slate-500 mb-1.5 text-center">Documentos · toca para ver</p>
              <div className="flex flex-wrap justify-center gap-1.5">
                {documentos.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => { llamada.pausar(); setVisor(d); }}
                    className="flex items-center gap-1.5 max-w-full text-[11px] font-semibold text-sky-200 bg-sky-500/10 border border-sky-500/30 hover:bg-sky-500/20 rounded-full px-2.5 py-1"
                  >
                    {esImagen(d.nombre) ? <ImageIcon className="w-3.5 h-3.5 shrink-0" /> : <FileText className="w-3.5 h-3.5 shrink-0" />}
                    <span className="truncate">{d.tipo}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </LlamadaPanel>
      )}

      {visor && (
        <VisorDocumento
          url={visor.url}
          nombre={visor.nombre}
          titulo={`${visor.tipo} · ${visor.beneficiario}`}
          onCerrar={() => setVisor(null)}
        />
      )}
    </>
  );
}
