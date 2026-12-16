"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Dimensiones } from "../types";
import {
  AlertTriangle, Box, Home, Layers, Loader2, Maximize2, Minimize2, Plus, RotateCcw, Scissors, Sliders, X,
} from "lucide-react";
import { generarDistribucion } from "@/lib/vivienda-layout";
import type { Vista } from "./vivienda/Vivienda3D";

const Vivienda3D = dynamic(() => import("./vivienda/Vivienda3D"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center text-slate-400">
      <Loader2 className="size-5 animate-spin" />
    </div>
  ),
});

interface InteractivePlanoProps {
  dimensiones: Dimensiones;
  onChange: (dims: Dimensiones) => void;
}

interface Plantilla { label: string; largo: number; ancho: number; hab: number }

const BASE_PLANTILLAS: Plantilla[] = [
  { label: "35 m²", largo: 7.0, ancho: 5.0, hab: 1 },
  { label: "40 m²", largo: 8.0, ancho: 5.0, hab: 2 },
  { label: "42 m²", largo: 7.0, ancho: 6.0, hab: 2 },
  { label: "49 m²", largo: 7.0, ancho: 7.0, hab: 2 },
  { label: "56 m²", largo: 8.0, ancho: 7.0, hab: 2 },
];
const LS_KEY = "tp-plantillas-vivienda";

const chip = (active: boolean) =>
  `min-h-10 rounded-full px-3.5 text-[13px] font-medium tabular-nums transition-colors ${
    active ? "bg-white text-slate-950" : "bg-white/[0.06] text-slate-300 hover:bg-white/10 hover:text-white"
  }`;
const field = "w-full min-h-11 rounded-2xl border border-slate-800 bg-slate-950 px-3.5 text-[15px] text-white outline-none focus:border-sky-400";

function Slider({ label, value, min, max, step, onChange, suffix = "m" }: {
  label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; suffix?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="flex justify-between text-[13px]">
        <span className="text-slate-400">{label}</span>
        <span className="font-medium tabular-nums text-white">{value.toFixed(2)} {suffix}</span>
      </span>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="h-2 w-full cursor-pointer appearance-none rounded-lg border border-slate-800 bg-slate-950 accent-sky-500"
      />
    </label>
  );
}

export default function InteractivePlano({ dimensiones, onChange }: InteractivePlanoProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [vista, setVista] = useState<Vista>("3d");
  const [cortados, setCortados] = useState(true);
  const [techo, setTecho] = useState(false);
  const [reset, setReset] = useState(0);
  const [custom, setCustom] = useState<Plantilla[]>([]);
  const [adding, setAdding] = useState(false);
  const [nueva, setNueva] = useState({ largo: "9", ancho: "7", hab: "3" });
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const { largo, ancho, altura, espesorMuro, habitaciones } = dimensiones;
  const area = largo * ancho;
  const layout = useMemo(
    () => generarDistribucion({ largo, ancho, altura, espesorMuro, habitaciones }),
    [largo, ancho, altura, espesorMuro, habitaciones]
  );

  // Áreas estándar personalizadas: servidor (todas tus sesiones) con copia local de respaldo
  useEffect(() => {
    let cancelled = false;
    const local = (() => { try { return JSON.parse(localStorage.getItem(LS_KEY) || "[]"); } catch { return []; } })();
    fetch("/api/plantillas-vivienda")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((list: Plantilla[]) => { if (!cancelled) setCustom(Array.isArray(list) && list.length ? list : local); })
      .catch(() => { if (!cancelled) setCustom(local); });
    return () => { cancelled = true; };
  }, []);

  const persist = async (list: Plantilla[]) => {
    setCustom(list);
    try { localStorage.setItem(LS_KEY, JSON.stringify(list)); } catch { /* sin espacio */ }
    try {
      const r = await fetch("/api/plantillas-vivienda", {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plantillas: list }),
      });
      setSaveMsg(r.ok ? null : "Guardada solo en este dispositivo (no se pudo sincronizar).");
    } catch {
      setSaveMsg("Guardada solo en este dispositivo (sin conexión).");
    }
  };

  const set = (patch: Partial<Dimensiones>) => onChange({ ...dimensiones, ...patch });

  const addPlantilla = () => {
    const l = parseFloat(nueva.largo), a = parseFloat(nueva.ancho), h = parseInt(nueva.hab);
    if (!(l >= 3 && l <= 30 && a >= 3 && a <= 30 && h >= 1 && h <= 6)) return;
    const p = { label: `${(l * a).toFixed(l * a % 1 ? 1 : 0)} m²`, largo: l, ancho: a, hab: h };
    persist([...custom, p]);
    set({ largo: l, ancho: a, habitaciones: h });
    setAdding(false);
  };

  const all = [...BASE_PLANTILLAS.map((p) => ({ ...p, base: true })), ...custom.map((p) => ({ ...p, base: false }))];
  const maxL = Math.max(12, ...all.map((p) => p.largo), largo);
  const maxA = Math.max(10, ...all.map((p) => p.ancho), ancho);

  const viewer = (tall: boolean) => (
    <div className={`relative overflow-hidden rounded-[20px] border border-slate-800 ${tall ? "h-full" : "h-[420px] sm:h-[480px]"}`}>
      <Vivienda3D dimensiones={dimensiones} vista={vista} murosCortados={cortados} mostrarTecho={techo} resetNonce={reset} />
      <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          <div className="flex rounded-full bg-slate-950/85 p-1">
            <button type="button" onClick={() => setVista("3d")} className={`inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-[13px] font-medium ${vista === "3d" ? "bg-white text-slate-950" : "text-slate-300"}`}>
              <Box className="size-3.5" />3D
            </button>
            <button type="button" onClick={() => setVista("planta")} className={`inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-[13px] font-medium ${vista === "planta" ? "bg-white text-slate-950" : "text-slate-300"}`}>
              <Layers className="size-3.5" />Planta
            </button>
          </div>
          <button type="button" onClick={() => setCortados((v) => !v)} aria-pressed={cortados} className={`inline-flex min-h-11 items-center gap-1 rounded-full px-3.5 text-[13px] font-medium ${cortados ? "bg-white text-slate-950" : "bg-slate-950/85 text-slate-300"}`} title="Cortar los muros a 1.20 m para ver el interior">
            <Scissors className="size-3.5" />Corte
          </button>
          {!cortados && (
            <button type="button" onClick={() => setTecho((v) => !v)} aria-pressed={techo} className={`min-h-11 rounded-full px-3.5 text-[13px] font-medium ${techo ? "bg-white text-slate-950" : "bg-slate-950/85 text-slate-300"}`}>
              Techo
            </button>
          )}
        </div>
        <div className="flex shrink-0 gap-1.5">
          <button type="button" onClick={() => setReset((n) => n + 1)} className="flex size-11 items-center justify-center rounded-full bg-slate-950/85 text-slate-200 hover:text-white" aria-label="Centrar vista">
            <RotateCcw className="size-4" />
          </button>
          {!tall && (
            <button type="button" onClick={() => setIsFullscreen(true)} className="flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full bg-slate-950/85 px-3 text-[13px] font-medium text-slate-200 hover:text-white" aria-label="Ampliar a pantalla completa">
              <Maximize2 className="size-4" /><span className="hidden sm:inline">Ampliar</span>
            </button>
          )}
        </div>
      </div>
      <p className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-slate-950/70 px-3 py-1 text-[11px] text-slate-300">
        {vista === "3d" ? "Arrastra para girar · rueda o pellizco para acercar" : "Vista en planta · arrastra para mover"}
      </p>
    </div>
  );

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-5 lg:grid-cols-5">
      {/* Parámetros */}
      <div className="space-y-5 rounded-[24px] border border-slate-800 bg-slate-900 p-5 lg:col-span-2">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="flex items-center gap-2 text-[15px] font-medium text-white">
            <Sliders className="size-4 text-sky-400" /> Parámetros de la vivienda
          </h3>
          <span className="rounded-full bg-sky-500/10 px-2.5 py-1 text-[12px] font-medium tabular-nums text-sky-300">{area.toFixed(2)} m²</span>
        </div>

        {/* Áreas estándar */}
        <div className="space-y-2">
          <span className="block text-[13px] text-slate-400">Área estándar (plantilla)</span>
          <div className="flex flex-wrap gap-1.5">
            {all.map((p, idx) => {
              const active = Math.abs(largo - p.largo) < 0.01 && Math.abs(ancho - p.ancho) < 0.01 && habitaciones === p.hab;
              return (
                <span key={idx} className="relative inline-flex">
                  <button type="button" onClick={() => set({ largo: p.largo, ancho: p.ancho, habitaciones: p.hab })} className={`${chip(active)} ${p.base ? "" : "pr-8"}`} title={`${p.largo} × ${p.ancho} m · ${p.hab} dorm.`}>
                    {p.label}{p.base ? "" : ` · ${p.hab}D`}
                  </button>
                  {!p.base && (
                    <button
                      type="button"
                      onClick={() => persist(custom.filter((_, i) => i !== idx - BASE_PLANTILLAS.length))}
                      className={`absolute right-1 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full ${active ? "text-slate-500 hover:text-rose-600" : "text-slate-500 hover:text-rose-300"}`}
                      aria-label={`Quitar plantilla ${p.label}`}
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </span>
              );
            })}
            <button type="button" onClick={() => setAdding((v) => !v)} className="inline-flex min-h-10 items-center gap-1 rounded-full border border-dashed border-slate-700 px-3.5 text-[13px] font-medium text-slate-300 hover:border-sky-400 hover:text-white">
              <Plus className="size-3.5" /> Nueva área
            </button>
          </div>
          {adding && (
            <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950 p-3">
              <div className="grid grid-cols-3 gap-2">
                <label className="block"><span className="mb-1 block text-[12px] text-slate-500">Frente (m)</span>
                  <input className={field} inputMode="decimal" value={nueva.largo} onChange={(e) => setNueva({ ...nueva, largo: e.target.value })} /></label>
                <label className="block"><span className="mb-1 block text-[12px] text-slate-500">Fondo (m)</span>
                  <input className={field} inputMode="decimal" value={nueva.ancho} onChange={(e) => setNueva({ ...nueva, ancho: e.target.value })} /></label>
                <label className="block"><span className="mb-1 block text-[12px] text-slate-500">Dormitorios</span>
                  <select className={field} value={nueva.hab} onChange={(e) => setNueva({ ...nueva, hab: e.target.value })}>
                    {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select></label>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] tabular-nums text-slate-400">
                  = {((parseFloat(nueva.largo) || 0) * (parseFloat(nueva.ancho) || 0)).toFixed(2)} m²
                </span>
                <button type="button" onClick={addPlantilla} className="min-h-10 rounded-full bg-white px-4 text-[13px] font-medium text-slate-950 hover:bg-slate-200">Guardar área</button>
              </div>
            </div>
          )}
          {saveMsg && <p className="text-[12px] text-amber-300">{saveMsg}</p>}
        </div>

        <Slider label="Frente de la vivienda" value={largo} min={4} max={maxL} step={0.05} onChange={(v) => set({ largo: v })} />
        <Slider label="Fondo de la vivienda" value={ancho} min={4} max={maxA} step={0.05} onChange={(v) => set({ ancho: v })} />
        <Slider label="Altura de muros" value={altura} min={2.4} max={3.3} step={0.05} onChange={(v) => set({ altura: v })} />

        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1.5">
            <span className="block text-[13px] text-slate-400">Distribución</span>
            <select value={habitaciones} onChange={(e) => set({ habitaciones: parseInt(e.target.value) })} className={field}>
              {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} {n === 1 ? "Dormitorio" : "Dormitorios"}</option>)}
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="block text-[13px] text-slate-400">Muro (espesor)</span>
            <select value={espesorMuro} onChange={(e) => set({ espesorMuro: parseFloat(e.target.value) })} className={field}>
              <option value={0.15}>Soga (15 cm)</option>
              <option value={0.25}>Cabeza (25 cm)</option>
            </select>
          </label>
        </div>

        {layout.avisos.map((a, i) => (
          <p key={i} className="flex items-start gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-[13px] text-amber-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {a}
          </p>
        ))}

        {/* Cuadro de áreas */}
        <div className="rounded-2xl bg-white/[0.04] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[13px] text-slate-400">Área construida</span>
            <span className="flex items-center gap-2 text-[22px] font-medium tabular-nums text-white"><Home className="size-5 text-sky-400" />{area.toFixed(2)} m²</span>
          </div>
          <ul className="mt-3 space-y-1 border-t border-slate-800 pt-3 text-[13px]">
            {layout.rooms.filter((r) => r.kind !== "pasadizo").map((r, i) => (
              <li key={i} className="flex justify-between gap-2">
                <span className="text-slate-300">{r.name}</span>
                <span className="tabular-nums text-slate-400">{(r.x1 - r.x0).toFixed(2)} × {(r.z1 - r.z0).toFixed(2)} m</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Modelo 3D */}
      <div className="space-y-3 rounded-[24px] border border-slate-800 bg-slate-900 p-4 lg:col-span-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
          <h3 className="text-[15px] font-medium text-white">Modelo 3D de la vivienda</h3>
          <p className="text-[12px] text-slate-400">
            Sala-comedor, cocina, baño y {habitaciones} {habitaciones === 1 ? "dormitorio" : "dormitorios"} · lavadero posterior
          </p>
        </div>
        {!isFullscreen && viewer(false)}
      </div>

      {isFullscreen && (
        <div className="fixed inset-0 z-[80] flex flex-col gap-3 bg-slate-950 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))] sm:p-5" role="dialog" aria-modal="true" aria-label="Vivienda en pantalla completa">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate text-[17px] font-medium text-white">Vivienda {area.toFixed(2)} m² · {habitaciones} {habitaciones === 1 ? "dormitorio" : "dormitorios"}</h2>
              <p className="text-[13px] tabular-nums text-slate-400">{largo.toFixed(2)} m de frente × {ancho.toFixed(2)} m de fondo</p>
            </div>
            <button onClick={() => setIsFullscreen(false)} className="flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-white/[0.08] px-4 text-[14px] font-medium text-white hover:bg-white/15">
              <Minimize2 className="size-4" /> Cerrar
            </button>
          </div>
          <div className="min-h-0 flex-1">{viewer(true)}</div>
        </div>
      )}
    </div>
  );
}
