"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, Download, ExternalLink, Loader2, FileWarning } from "lucide-react";

/* Muestra un documento a pantalla completa: imágenes ajustadas a la pantalla y PDF
   dibujado página por página (funciona igual en iPhone, Android y PC). */

interface Props {
  url: string;
  nombre: string;
  titulo: string;
  onCerrar: () => void;
}

type Tipo = "cargando" | "imagen" | "pdf" | "otro" | "error";

const esImagenNombre = (n: string) => /\.(jpe?g|png|webp|gif|heic|heif|bmp)(\?|#|$)/i.test(n);
const esPdfNombre = (n: string) => /\.pdf(\?|#|$)/i.test(n);

export default function VisorDocumento({ url, nombre, titulo, onCerrar }: Props) {
  const [tipo, setTipo] = useState<Tipo>("cargando");
  const [objUrl, setObjUrl] = useState<string>("");
  const [paginas, setPaginas] = useState(0);
  const contRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelado = false;
    let creado = "";
    (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error("no disponible");
        const blob = await res.blob();
        if (cancelado) return;
        creado = URL.createObjectURL(blob);
        setObjUrl(creado);
        const t = blob.type || "";
        if (t.startsWith("image/") || (!t.includes("pdf") && esImagenNombre(nombre + url))) { setTipo("imagen"); return; }
        if (!t.includes("pdf") && !esPdfNombre(nombre + url)) { setTipo("otro"); return; }
        setTipo("pdf");
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        const doc = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
        if (cancelado) return;
        setPaginas(doc.numPages);
        const cont = contRef.current;
        if (!cont) return;
        cont.innerHTML = "";
        const ancho = Math.min(cont.clientWidth || window.innerWidth, 1100);
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        for (let i = 1; i <= Math.min(doc.numPages, 40); i++) {
          const page = await doc.getPage(i);
          if (cancelado) return;
          const base = page.getViewport({ scale: 1 });
          const vp = page.getViewport({ scale: (ancho / base.width) * dpr });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(vp.width);
          canvas.height = Math.floor(vp.height);
          canvas.style.width = `${ancho}px`;
          canvas.style.maxWidth = "100%";
          canvas.style.height = "auto";
          canvas.className = "block mx-auto bg-white rounded-md shadow-lg";
          cont.appendChild(canvas);
          await page.render({ canvas, canvasContext: canvas.getContext("2d")!, viewport: vp }).promise;
        }
      } catch {
        if (!cancelado) setTipo((t) => (t === "pdf" ? "otro" : "error"));
      }
    })();
    return () => { cancelado = true; if (creado) URL.revokeObjectURL(creado); };
  }, [url, nombre]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onCerrar(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onCerrar]);

  // En <body> para cubrir toda la pantalla aunque se abra desde la barra superior
  return createPortal(
    <div role="dialog" aria-label={`Documento: ${titulo}`} className="fixed inset-0 z-[70] bg-black flex flex-col">
      <div className="flex items-center gap-2 px-3 sm:px-5 py-2.5 pt-[calc(env(safe-area-inset-top,0px)+0.625rem)] border-b border-white/10 bg-black/60 backdrop-blur">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-white truncate">{titulo}</p>
          <p className="text-[11px] text-slate-400 truncate">{nombre}{paginas > 1 ? ` · ${paginas} páginas` : ""}</p>
        </div>
        {objUrl && (
          <a href={objUrl} download={nombre} className="size-10 grid place-items-center rounded-full bg-white/10 text-white hover:bg-white/20" aria-label="Descargar" title="Descargar">
            <Download className="w-4 h-4" />
          </a>
        )}
        <a href={url} target="_blank" rel="noopener noreferrer" className="size-10 grid place-items-center rounded-full bg-white/10 text-white hover:bg-white/20" aria-label="Abrir en otra pestaña" title="Abrir en otra pestaña">
          <ExternalLink className="w-4 h-4" />
        </a>
        <button type="button" onClick={onCerrar} className="size-10 grid place-items-center rounded-full bg-white text-black hover:bg-slate-200" aria-label="Cerrar documento">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-auto overscroll-contain p-2 sm:p-4 pb-[calc(env(safe-area-inset-bottom,0px)+1rem)]">
        {tipo === "cargando" && (
          <div className="h-full grid place-items-center text-slate-400 text-sm"><span className="flex items-center gap-2"><Loader2 className="w-5 h-5 animate-spin" /> Abriendo documento…</span></div>
        )}
        {tipo === "imagen" && objUrl && (
          <img src={objUrl} alt={titulo} className="mx-auto max-w-full max-h-full object-contain h-full" />
        )}
        <div ref={contRef} className={tipo === "pdf" ? "space-y-3" : "hidden"} />
        {(tipo === "otro" || tipo === "error") && (
          <div className="h-full grid place-items-center text-center text-slate-300 text-sm px-6">
            <div className="space-y-3">
              <FileWarning className="w-10 h-10 mx-auto text-amber-400" />
              <p>{tipo === "error" ? "No se pudo abrir el archivo. Puede que ya no exista." : "Este archivo no se puede mostrar aquí."}</p>
              <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full bg-white text-black font-bold px-4 py-2 text-xs"><ExternalLink className="w-4 h-4" /> Abrir en otra pestaña</a>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
