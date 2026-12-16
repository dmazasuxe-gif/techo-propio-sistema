"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Layers, MapPin, Maximize2, MessageCircle, Search, X } from "lucide-react";
import { ESTADOS, ESTADO_META, formatoPrecio, type EstadoLote, type Showroom, type ShowroomLote } from "@/lib/showroom";
import type { Showroom3DHandle } from "./Showroom3D";

const Showroom3D = dynamic(() => import("./Showroom3D"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center text-[14px] text-ink-soft">Cargando el proyecto en 3D…</div>
  ),
});

const m = (n: number) => n.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Chip({ activo, color, children, onClick }: { activo: boolean; color?: string; children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium transition-colors ${
        activo ? "bg-ink text-white" : "bg-white text-ink hover:bg-ink/[0.06]"
      }`}
    >
      {color && <span className="size-2.5 rounded-full" style={{ background: color }} />}
      {children}
    </button>
  );
}

function DetalleLote({ lote, showroom, whatsapp, onCerrar }: { lote: ShowroomLote; showroom: Showroom; whatsapp: string; onCerrar: () => void }) {
  const meta = ESTADO_META[lote.estado];
  const texto = `Hola, me interesa el lote ${lote.lt} de la manzana ${lote.mz} del proyecto ${showroom.nombre}. ¿Me pueden dar más información?`;
  const link = whatsapp ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(texto)}` : "";
  const porM2 = lote.precio && lote.area ? lote.precio / lote.area : null;
  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[13px] font-medium text-ink-soft">Manzana {lote.mz}</p>
          <h2 className="text-[34px] font-medium leading-none tracking-[-0.03em]">Lote {lote.lt}</h2>
        </div>
        <button type="button" onClick={onCerrar} className="flex size-10 items-center justify-center rounded-full bg-ink/[0.05] transition-colors hover:bg-ink/10" aria-label="Cerrar detalle del lote">
          <X className="size-4" />
        </button>
      </div>
      <span className="mt-3 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[13px] font-medium" style={{ background: `${meta.color}1f`, color: meta.color }}>
        <span className="size-2 rounded-full" style={{ background: meta.color }} />
        {meta.label}
      </span>

      <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-[20px] bg-ink/[0.08]">
        {[
          ["Área", `${m(lote.area)} m²`],
          ["Frente × fondo", `${m(lote.frente)} × ${m(lote.fondo)} m`],
          ["Perímetro", `${m(lote.perimetro)} ml`],
          ["Precio", formatoPrecio(lote.precio, showroom.moneda)],
        ].map(([k, v]) => (
          <div key={k} className="bg-white p-3.5">
            <dt className="text-[12px] text-ink-soft">{k}</dt>
            <dd className="mt-0.5 text-[16px] font-medium tabular-nums tracking-[-0.01em]">{v}</dd>
          </div>
        ))}
      </dl>
      {porM2 && (
        <p className="mt-2 text-[13px] text-ink-soft tabular-nums">
          Equivale a {formatoPrecio(Math.round(porM2), showroom.moneda)} por m²
        </p>
      )}

      {link && lote.estado !== "vendido" && (
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-5 flex min-h-12 items-center justify-center gap-2 rounded-full bg-ink px-5 text-[15px] font-medium text-white transition-colors hover:bg-black"
        >
          <MessageCircle className="size-4" />
          {lote.estado === "separado" ? "Preguntar si se libera" : "Me interesa este lote"}
        </a>
      )}
      {lote.estado === "vendido" && (
        <p className="mt-5 rounded-[16px] bg-ink/[0.04] p-3.5 text-[14px] text-ink-soft">Este lote ya fue vendido. Mira los lotes en verde: siguen disponibles.</p>
      )}
    </div>
  );
}

export default function ShowroomVista({ showroom, whatsapp, logo }: { showroom: Showroom; whatsapp: string; logo: string | null }) {
  const [sel, setSel] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<EstadoLote | "todos">("todos");
  const [buscar, setBuscar] = useState("");
  const [lista, setLista] = useState(false);
  const visor = useRef<Showroom3DHandle>(null);
  // en celular y tablet la hoja inferior tapa la mitad de abajo: el lote elegido se muestra más arriba
  const [angosto, setAngosto] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const f = () => setAngosto(mq.matches);
    f();
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, []);

  const conteo = useMemo(() => {
    const c: Record<string, number> = {};
    for (const l of showroom.lotes) c[l.estado] = (c[l.estado] || 0) + 1;
    return c;
  }, [showroom.lotes]);
  const lote = sel ? showroom.lotes.find((l) => l.id === sel) || null : null;
  const precios = showroom.lotes.filter((l) => l.estado === "disponible" && l.precio).map((l) => l.precio!) ;
  const desde = precios.length ? Math.min(...precios) : null;
  const filtrados = showroom.lotes.filter((l) => {
    if (filtro !== "todos" && l.estado !== filtro) return false;
    const q = buscar.trim().toLowerCase().replace(/\s+/g, "");
    if (!q) return true;
    return [`${l.mz}${l.lt}`, `${l.mz}-${l.lt}`, `mz${l.mz}lt${l.lt}`, l.lt].some((s) => s.toLowerCase().includes(q));
  });
  const wppGeneral = whatsapp
    ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(`Hola, quiero información del proyecto ${showroom.nombre}.`)}`
    : "";

  const filtros = (
    <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
      <Chip activo={filtro === "todos"} onClick={() => setFiltro("todos")}>Todos · {showroom.lotes.length}</Chip>
      {ESTADOS.filter((e) => conteo[e.value]).map((e) => (
        <Chip key={e.value} activo={filtro === e.value} color={e.color} onClick={() => setFiltro(filtro === e.value ? "todos" : e.value)}>
          {e.label} · {conteo[e.value]}
        </Chip>
      ))}
    </div>
  );

  const listaLotes = (
    <div>
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-faint" />
        <input
          value={buscar}
          onChange={(e) => setBuscar(e.target.value)}
          placeholder="Buscar lote (ej. A7)"
          className="min-h-11 w-full rounded-full bg-ink/[0.04] pl-10 pr-4 text-[16px] outline-none placeholder:text-ink-faint focus:ring-2 focus:ring-ink sm:text-[14px]"
        />
      </label>
      <ul className="mt-3 grid grid-cols-1 gap-1">
        {filtrados.map((l) => (
          <li key={l.id}>
            <button
              type="button"
              onClick={() => { setSel(l.id); setLista(false); }}
              className="flex w-full items-center justify-between gap-3 rounded-[14px] px-3 py-2.5 text-left transition-colors hover:bg-ink/[0.04]"
            >
              <span className="flex items-center gap-3">
                <span className="size-2.5 rounded-full" style={{ background: ESTADO_META[l.estado].color }} />
                <span className="text-[15px] font-medium">Mz {l.mz} · Lote {l.lt}</span>
              </span>
              <span className="text-right text-[13px] tabular-nums text-ink-soft">
                {m(l.area)} m² · {formatoPrecio(l.precio, showroom.moneda)}
              </span>
            </button>
          </li>
        ))}
        {filtrados.length === 0 && <li className="px-3 py-4 text-[14px] text-ink-soft">No hay lotes con ese filtro.</li>}
      </ul>
    </div>
  );

  return (
    <main className="relative h-[100dvh] w-full overflow-hidden bg-[#e4e9e6] text-ink" style={{ fontFamily: "var(--font-inter)" }}>
      {/* en escritorio el 3D ocupa el espacio libre a la izquierda del panel */}
      <div className="absolute inset-0 isolate z-0 lg:right-[400px]">
        <Showroom3D showroom={showroom} seleccionado={sel} onSeleccionar={setSel} filtro={filtro} controlRef={visor} brujulaClass="left-3 top-[84px] sm:left-5 sm:top-[100px]" subirVista={angosto && (sel || lista) ? 0.24 : 0} />
      </div>

      {/* Cabecera */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-3 p-3 sm:p-5" style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}>
        <div className="pointer-events-auto flex min-w-0 items-center gap-3 rounded-[22px] bg-white/90 p-2 pr-4 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.18)] backdrop-blur-xl">
          <Link href="/#proyectos-avn" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-ink/[0.05] transition-colors hover:bg-ink/10" aria-label="Volver a la página web">
            <ArrowLeft className="size-4" />
          </Link>
          {logo && <img src={logo} alt="" className="hidden size-10 shrink-0 rounded-full object-contain sm:block" />}
          <div className="min-w-0">
            <h1 className="truncate text-[16px] font-medium leading-tight tracking-[-0.015em] sm:text-[18px]">{showroom.nombre}</h1>
            {showroom.ubicacion && (
              <p className="flex items-center gap-1 truncate text-[12px] text-ink-soft sm:text-[13px]">
                <MapPin className="size-3.5 shrink-0 text-accent" />
                {showroom.ubicacion}
              </p>
            )}
          </div>
        </div>
        <div className="pointer-events-auto flex shrink-0 gap-2">
          <button type="button" onClick={() => visor.current?.vistaPlanta()} className="flex size-11 items-center justify-center rounded-full bg-white/90 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.25)] backdrop-blur-xl transition-colors hover:bg-white" aria-label="Ver desde arriba" title="Ver desde arriba">
            <Layers className="size-4" />
          </button>
          <button type="button" onClick={() => { setSel(null); visor.current?.vistaGeneral(); }} className="flex size-11 items-center justify-center rounded-full bg-white/90 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.25)] backdrop-blur-xl transition-colors hover:bg-white" aria-label="Vista general" title="Vista general">
            <Maximize2 className="size-4" />
          </button>
        </div>
      </header>

      {/* Escritorio: panel lateral */}
      <aside className="absolute bottom-5 right-5 top-[92px] z-10 hidden w-[380px] flex-col overflow-hidden rounded-[28px] bg-white/95 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_24px_48px_-24px_rgba(0,0,0,0.25)] backdrop-blur-xl lg:flex">
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {lote ? (
            <DetalleLote lote={lote} showroom={showroom} whatsapp={whatsapp} onCerrar={() => setSel(null)} />
          ) : (
            <>
              <p className="text-[13px] font-medium text-ink-soft">Toca un lote para ver sus medidas y precio</p>
              <div className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-[20px] bg-ink/[0.08]">
                <div className="bg-white p-3.5">
                  <p className="text-[12px] text-ink-soft">Disponibles</p>
                  <p className="text-[26px] font-medium tabular-nums tracking-[-0.02em]">{conteo.disponible || 0}<span className="text-[15px] text-ink-faint"> / {showroom.lotes.length}</span></p>
                </div>
                <div className="bg-white p-3.5">
                  <p className="text-[12px] text-ink-soft">Precio desde</p>
                  <p className="text-[22px] font-medium tabular-nums tracking-[-0.02em]">{formatoPrecio(desde, showroom.moneda)}</p>
                </div>
              </div>
              {showroom.descripcion && <p className="mt-4 whitespace-pre-wrap text-[14px] leading-[1.6] text-ink-soft">{showroom.descripcion}</p>}
              <div className="mt-5">{listaLotes}</div>
            </>
          )}
        </div>
        <div className="border-t border-ink/[0.08] p-4">
          {filtros}
          {wppGeneral && (
            <a href={wppGeneral} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-[14px] font-medium underline decoration-ink/25 underline-offset-4 hover:decoration-ink">
              Consultar por el proyecto <ArrowUpRight className="size-4" />
            </a>
          )}
        </div>
      </aside>

      {/* Celular y tablet: hoja inferior */}
      <div className="absolute inset-x-0 bottom-0 z-10 p-3 lg:hidden" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
        <div className="max-h-[62dvh] overflow-y-auto rounded-[26px] bg-white/95 p-4 shadow-[0_-8px_32px_-16px_rgba(0,0,0,0.25)] backdrop-blur-xl">
          {lote ? (
            <DetalleLote lote={lote} showroom={showroom} whatsapp={whatsapp} onCerrar={() => setSel(null)} />
          ) : lista ? (
            <>
              <div className="mb-3 flex items-center justify-between">
                <p className="text-[15px] font-medium">Lotes</p>
                <button type="button" onClick={() => setLista(false)} className="flex size-10 items-center justify-center rounded-full bg-ink/[0.05]" aria-label="Cerrar lista">
                  <X className="size-4" />
                </button>
              </div>
              {listaLotes}
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3">
                <p className="text-[14px] text-ink-soft">
                  <span className="font-medium text-ink">{conteo.disponible || 0} disponibles</span> de {showroom.lotes.length}
                  {desde ? <> · desde {formatoPrecio(desde, showroom.moneda)}</> : null}
                </p>
                <button type="button" onClick={() => setLista(true)} className="min-h-10 shrink-0 rounded-full bg-ink px-4 text-[13px] font-medium text-white">
                  Ver lotes
                </button>
              </div>
              <div className="mt-3">{filtros}</div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
