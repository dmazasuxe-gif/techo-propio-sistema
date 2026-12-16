"use client";

/* Panel para crear y editar el showroom 3D de un proyecto AVN:
   1) se sube el plano de la lotización (DXF), 2) se define el terreno (plano, con
   pendiente o con alturas de Google Earth), 3) se pone precio y estado a cada lote. */

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ExternalLink, Loader2, Mountain, Save, Trash2, UploadCloud, X } from "lucide-react";
import { analizarDxf, leerArchivoDxf, type DxfAnalisis } from "@/lib/catastro";
import {
  ESTADOS, ESTADO_META, alturasAlPlano, capasSugeridas, convertirDxfShowroom, formatoPrecio, leerAlturasGoogleEarth, slugify,
  type AlturasGoogleEarth, type CapasShowroom, type DireccionPendiente, type EstadoLote, type Showroom, type ShowroomLote,
} from "@/lib/showroom";
import type { Showroom3DHandle } from "@/app/components/showroom/Showroom3D";

const Showroom3D = dynamic(() => import("@/app/components/showroom/Showroom3D"), { ssr: false });

const inputCls =
  "w-full min-h-11 rounded-2xl bg-white px-4 text-[15px] text-[#17181a] outline-none ring-1 ring-[#17181a]/12 transition-shadow placeholder:text-[#8b8d93] focus:ring-2 focus:ring-[#17181a]";
const labelCls = "mb-1.5 block text-[13px] font-medium text-[#5e6066]";
const card = "rounded-[24px] bg-white p-5";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className={labelCls}>{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[12px] text-[#8b8d93]">{hint}</span>}
    </label>
  );
}

const DIRECCIONES: { v: DireccionPendiente; l: string }[] = [
  { v: 0, l: "Norte" }, { v: 45, l: "Noreste" }, { v: 90, l: "Este" }, { v: 135, l: "Sureste" },
  { v: 180, l: "Sur" }, { v: 225, l: "Suroeste" }, { v: 270, l: "Oeste" }, { v: 315, l: "Noroeste" },
];

const CAPAS: { k: keyof CapasShowroom; l: string; tipo: "polys" | "texts"; req?: boolean }[] = [
  { k: "lotes", l: "Lotes (polígonos)", tipo: "polys", req: true },
  { k: "numeros", l: "Números de lote", tipo: "texts", req: true },
  { k: "manzanas", l: "Manzanas (polígonos)", tipo: "polys" },
  { k: "etiquetasMz", l: "Nombres de manzana", tipo: "texts" },
  { k: "perimetro", l: "Perímetro del terreno", tipo: "polys" },
  { k: "vias", l: "Calles / vías", tipo: "polys" },
  { k: "verdes", l: "Áreas verdes", tipo: "polys" },
  { k: "estacionamientos", l: "Estacionamientos", tipo: "polys" },
  { k: "otros", l: "Otras áreas (residuos, comunal)", tipo: "polys" },
];

const vacio = (nombre: string, ubicacion: string): Showroom => ({
  slug: slugify(nombre), nombre, ubicacion, descripcion: "", moneda: "PEN", whatsapp: "",
  lotes: [], geo: { vias: [], verdes: [], estacionamientos: [], otros: [], manzanas: [] },
  terreno: { modo: "plano" }, origenUtm: null,
});

export default function ShowroomManager({
  slug, nombreProyecto, ubicacionProyecto, onGuardado, onEliminado, onCerrar,
}: {
  slug?: string;
  nombreProyecto: string;
  ubicacionProyecto?: string;
  onGuardado: (slug: string) => void;
  onEliminado: () => void;
  onCerrar: () => void;
}) {
  const [s, setS] = useState<Showroom>(() => vacio(nombreProyecto, ubicacionProyecto || ""));
  const [cargando, setCargando] = useState(!!slug);
  const [guardando, setGuardando] = useState(false);
  const [cambios, setCambios] = useState(false);
  const [analisis, setAnalisis] = useState<DxfAnalisis | null>(null);
  const [capas, setCapas] = useState<CapasShowroom | null>(null);
  const [avisos, setAvisos] = useState<string[]>([]);
  const [leyendo, setLeyendo] = useState(false);
  const [ge, setGe] = useState<AlturasGoogleEarth | null>(null);
  const [giro, setGiro] = useState(0);
  const [sel, setSel] = useState<string | null>(null);
  const [pm2, setPm2] = useState("");
  const dxfRef = useRef<HTMLInputElement>(null);
  const kmzRef = useRef<HTMLInputElement>(null);
  const visor = useRef<Showroom3DHandle>(null);
  const filas = useRef<Map<string, HTMLTableRowElement>>(new Map());

  const cambiar = (patch: Partial<Showroom>) => { setS((prev) => ({ ...prev, ...patch })); setCambios(true); };
  const cambiarLote = (id: string, patch: Partial<ShowroomLote>) => {
    setS((prev) => ({ ...prev, lotes: prev.lotes.map((l) => (l.id === id ? { ...l, ...patch } : l)) }));
    setCambios(true);
  };

  // Cargar el showroom existente
  useEffect(() => {
    if (!slug) return;
    let vivo = true;
    fetch(`/api/showrooms?slug=${encodeURIComponent(slug)}`)
      .then(async (r) => {
        if (r.status === 404) return null;
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "No se pudo cargar");
        return r.json();
      })
      .then((d) => { if (vivo && d) setS(d); })
      .catch((e) => alert(`No se pudo cargar el showroom: ${e.message}`))
      .finally(() => vivo && setCargando(false));
    return () => { vivo = false; };
  }, [slug]);

  // Al tocar un lote en el 3D, mostrar su fila
  useEffect(() => {
    if (sel) filas.current.get(sel)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [sel]);

  // Convertir el DXF con las capas elegidas
  const convertir = (a: DxfAnalisis, c: CapasShowroom) => {
    try {
      const r = convertirDxfShowroom(a, c, s.lotes);
      setAvisos(r.avisos);
      setS((prev) => ({
        ...prev, lotes: r.lotes, geo: r.geo,
        origenUtm: r.origenUtm ? { ...r.origenUtm, zona: prev.origenUtm?.zona || 18 } : null,
        // si cambia el plano, las alturas de Google Earth hay que volver a ubicarlas
        terreno: prev.terreno.modo === "puntos" && !ge ? { modo: "plano" } : prev.terreno,
      }));
      setCambios(true);
    } catch (e) {
      setAvisos([(e as Error).message]);
    }
  };

  const subirDxf = async (file: File) => {
    setLeyendo(true);
    try {
      const a = await analizarDxf(await leerArchivoDxf(file));
      const c = capasSugeridas(a);
      setAnalisis(a);
      setCapas(c);
      convertir(a, c);
    } catch (e) {
      alert(`No se pudo leer el DXF: ${(e as Error).message}`);
    } finally {
      setLeyendo(false);
    }
  };

  const aplicarAlturas = (datos: AlturasGoogleEarth, g: number, base = s) => {
    const puntos = alturasAlPlano(datos, base, g);
    cambiar({ terreno: { modo: "puntos", puntos, fuente: "Google Earth" } });
  };

  const subirKmz = async (file: File) => {
    try {
      const d = await leerAlturasGoogleEarth(file);
      setGe(d);
      if (s.origenUtm) cambiar({ origenUtm: { ...s.origenUtm, zona: d.zona } });
      aplicarAlturas(d, giro);
    } catch (e) {
      alert((e as Error).message);
    }
  };

  const guardar = async () => {
    if (!s.lotes.length) { alert("Primero sube el plano de la lotización (DXF)."); return; }
    if (!s.nombre.trim()) { alert("Ponle un nombre al showroom."); return; }
    setGuardando(true);
    try {
      let destino = slugify(s.slug || s.nombre);
      if (!slug) {
        // nombre web libre: si ya existe, se le agrega un número
        for (let i = 2; i < 30; i++) {
          const r = await fetch(`/api/showrooms?slug=${encodeURIComponent(destino)}`);
          if (r.status === 404) break;
          destino = `${slugify(s.nombre)}-${i}`;
        }
      }
      const r = await fetch("/api/showrooms", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...s, slug: destino }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401) throw new Error("tu sesión expiró. Vuelve a iniciar sesión");
      if (!r.ok) throw new Error(d.error || "error del servidor");
      setS(d);
      setCambios(false);
      onGuardado(d.slug);
    } catch (e) {
      alert(`No se pudo guardar el showroom: ${(e as Error).message}.`);
    } finally {
      setGuardando(false);
    }
  };

  const eliminar = async () => {
    if (!slug || !confirm(`¿Eliminar el showroom "${s.nombre}"? Se borran los precios y estados de sus lotes.`)) return;
    const r = await fetch(`/api/showrooms?slug=${encodeURIComponent(slug)}`, { method: "DELETE" });
    if (!r.ok) { alert("No se pudo eliminar el showroom."); return; }
    onEliminado();
  };

  const cerrar = () => {
    if (cambios && !confirm("Tienes cambios sin guardar en el showroom. ¿Salir de todos modos?")) return;
    onCerrar();
  };

  const aplicarPm2 = (soloDisponibles: boolean) => {
    const v = Number(pm2.replace(",", "."));
    if (!(v > 0)) { alert("Escribe el precio por m²."); return; }
    setS((prev) => ({
      ...prev,
      lotes: prev.lotes.map((l) => (soloDisponibles && l.estado !== "disponible" ? l : { ...l, precio: Math.round(l.area * v) })),
    }));
    setCambios(true);
  };

  const conteo = useMemo(() => {
    const c: Record<string, number> = {};
    s.lotes.forEach((l) => (c[l.estado] = (c[l.estado] || 0) + 1));
    return c;
  }, [s.lotes]);
  const t = s.terreno;
  const desnivelGE = t.modo === "puntos" && t.puntos?.length ? Math.max(...t.puntos.map((p) => p[2])) - Math.min(...t.puntos.map((p) => p[2])) : 0;
  const capasDe = (tipo: "polys" | "texts") => (analisis ? analisis.layers.filter((l) => l[tipo] > 0) : []);

  return (
    <div className="fixed inset-0 z-[90] flex flex-col bg-[#f7f7f8] text-[#17181a]" style={{ fontFamily: "var(--font-inter)" }} role="dialog" aria-modal="true" aria-label="Showroom 3D">
      {/* Barra superior */}
      <div className="flex items-center justify-between gap-3 border-b border-[#17181a]/10 bg-white px-4 py-3 md:px-6" style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}>
        <div className="min-w-0">
          <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#5e6066]">Showroom 3D</p>
          <p className="truncate text-[17px] font-medium tracking-[-0.01em]">{s.nombre || nombreProyecto}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {slug && (
            <a href={`/showroom/${slug}`} target="_blank" rel="noopener noreferrer" className="hidden min-h-10 items-center gap-2 rounded-full bg-[#17181a]/5 px-4 text-[13px] font-medium hover:bg-[#17181a]/10 sm:inline-flex">
              <ExternalLink className="size-4" /> Ver en la web
            </a>
          )}
          <button type="button" onClick={guardar} disabled={guardando || cargando} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#17181a] px-5 text-[14px] font-medium text-white hover:bg-[#2a2b2e] disabled:opacity-60">
            {guardando ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            {guardando ? "Guardando…" : "Guardar"}
          </button>
          <button type="button" onClick={cerrar} className="flex size-10 items-center justify-center rounded-full hover:bg-[#17181a]/5" aria-label="Cerrar">
            <X className="size-5" />
          </button>
        </div>
      </div>

      {cargando ? (
        <div className="flex flex-1 items-center justify-center gap-2 text-[15px] text-[#5e6066]"><Loader2 className="size-5 animate-spin" /> Cargando showroom…</div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12 lg:overflow-hidden">
          {/* Vista previa 3D */}
          <div className="relative isolate z-0 h-[52vh] lg:order-2 lg:col-span-7 lg:h-auto">
            {s.lotes.length ? (
              <>
                <Showroom3D showroom={s} seleccionado={sel} onSeleccionar={setSel} fondo="#eef0ec" controlRef={visor} />
                <div className="absolute left-3 top-3 flex flex-wrap gap-2">
                  {ESTADOS.filter((e) => conteo[e.value]).map((e) => (
                    <span key={e.value} className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-[12px] font-medium backdrop-blur">
                      <span className="size-2 rounded-full" style={{ background: e.color }} /> {e.label} {conteo[e.value]}
                    </span>
                  ))}
                </div>
                <button type="button" onClick={() => { setSel(null); visor.current?.vistaGeneral(); }} className="absolute right-3 top-3 min-h-10 rounded-full bg-white/90 px-4 text-[13px] font-medium backdrop-blur hover:bg-white">
                  Vista general
                </button>
              </>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 p-8 text-center text-[15px] text-[#5e6066]">
                <Mountain className="size-8 text-[#8b8d93]" />
                Sube el plano de la lotización en DXF para ver el proyecto en 3D.
              </div>
            )}
          </div>

          {/* Formulario */}
          <div className="space-y-4 p-4 lg:order-1 lg:col-span-5 lg:overflow-y-auto md:p-6">
            {/* 1. Datos */}
            <section className={card}>
              <p className="mb-4 text-[15px] font-medium">1. Datos del showroom</p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Field label="Nombre">
                    <input className={inputCls} value={s.nombre} onChange={(e) => cambiar({ nombre: e.target.value })} />
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  <Field label="Ubicación">
                    <input className={inputCls} value={s.ubicacion || ""} onChange={(e) => cambiar({ ubicacion: e.target.value })} placeholder="Jepelacio, Moyobamba" />
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  <Field label="Descripción corta (opcional)">
                    <textarea className={`${inputCls} min-h-20 py-3`} value={s.descripcion || ""} onChange={(e) => cambiar({ descripcion: e.target.value })} />
                  </Field>
                </div>
                <Field label="Moneda de los precios">
                  <select className={inputCls} value={s.moneda} onChange={(e) => cambiar({ moneda: e.target.value as Showroom["moneda"] })}>
                    <option value="PEN">Soles (S/)</option>
                    <option value="USD">Dólares (US$)</option>
                  </select>
                </Field>
                <Field label="WhatsApp (opcional)" hint="Si lo dejas vacío se usa el de la página web.">
                  <input className={inputCls} value={s.whatsapp || ""} onChange={(e) => cambiar({ whatsapp: e.target.value.replace(/[^\d]/g, "") })} inputMode="tel" placeholder="9XX XXX XXX" />
                </Field>
              </div>
            </section>

            {/* 2. Plano */}
            <section className={card}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[15px] font-medium">2. Plano de la lotización (DXF)</p>
                <button type="button" onClick={() => dxfRef.current?.click()} disabled={leyendo} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#17181a] px-4 text-[13px] font-medium text-white hover:bg-[#2a2b2e] disabled:opacity-60">
                  {leyendo ? <Loader2 className="size-4 animate-spin" /> : <UploadCloud className="size-4" />}
                  {s.lotes.length ? "Cambiar plano" : "Subir DXF"}
                </button>
                <input ref={dxfRef} type="file" accept=".dxf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) subirDxf(f); e.target.value = ""; }} />
              </div>
              <p className="mt-1 text-[13px] text-[#5e6066]">
                En AutoCAD: Guardar como → DXF. Cada lote debe ser una polilínea cerrada con su número dentro. Al cambiar el plano se conservan los precios y estados de los lotes que se llamen igual.
              </p>
              {s.lotes.length > 0 && (
                <p className="mt-3 rounded-[16px] bg-[#f7f7f8] p-3 text-[14px]">
                  <b>{s.lotes.length} lotes</b> en {new Set(s.lotes.map((l) => l.mz)).size} manzanas · {s.geo.vias.length} vías · {s.geo.verdes.length} áreas verdes · {s.geo.estacionamientos.length} estacionamientos
                  {s.geo.perimetro ? " · con perímetro" : ""}
                </p>
              )}
              {avisos.length > 0 && (
                <ul className="mt-3 space-y-1 rounded-[16px] bg-amber-50 p-3 text-[13px] text-amber-900">
                  {avisos.map((a, i) => <li key={i}>• {a}</li>)}
                </ul>
              )}
              {analisis && capas && (
                <details className="mt-3">
                  <summary className="cursor-pointer text-[13px] font-medium text-[#5e6066]">Capas del plano (ajústalas si algo no se reconoció)</summary>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {CAPAS.map((c) => (
                      <Field key={c.k} label={c.l + (c.req ? " *" : "")}>
                        <select
                          className={inputCls}
                          value={capas[c.k]}
                          onChange={(e) => { const nc = { ...capas, [c.k]: e.target.value }; setCapas(nc); convertir(analisis, nc); }}
                        >
                          <option value="">— Ninguna —</option>
                          {capasDe(c.tipo).map((l) => <option key={l.name} value={l.name}>{l.name} ({l[c.tipo]})</option>)}
                        </select>
                      </Field>
                    ))}
                  </div>
                </details>
              )}
            </section>

            {/* 3. Terreno */}
            <section className={card}>
              <p className="text-[15px] font-medium">3. Forma del terreno</p>
              <div className="mt-3 grid grid-cols-3 gap-1 rounded-full bg-[#f7f7f8] p-1">
                {([["plano", "Plano"], ["pendiente", "Con desnivel"], ["puntos", "Google Earth"]] as const).map(([v, l]) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => {
                      if (v === "puntos") { if (ge) aplicarAlturas(ge, giro); else kmzRef.current?.click(); return; }
                      cambiar({ terreno: v === "pendiente" ? { modo: "pendiente", desnivel: t.desnivel ?? 8, direccion: t.direccion ?? 0, inicio: t.inicio ?? 0.4, fin: t.fin ?? 1 } : { modo: "plano" } });
                    }}
                    className={`min-h-10 rounded-full text-[13px] font-medium transition-colors ${t.modo === v ? "bg-[#17181a] text-white" : "hover:bg-[#17181a]/5"}`}
                  >
                    {l}
                  </button>
                ))}
              </div>
              <input ref={kmzRef} type="file" accept=".kmz,.kml" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) subirKmz(f); e.target.value = ""; }} />

              {t.modo === "pendiente" && (
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label={`Desnivel total: ${t.desnivel ?? 0} m`} hint="Diferencia de altura entre la parte baja y la parte alta.">
                    <input type="range" min={0} max={30} step={0.5} value={t.desnivel ?? 0} onChange={(e) => cambiar({ terreno: { ...t, desnivel: Number(e.target.value) } })} className="w-full accent-[#17181a]" />
                  </Field>
                  <Field label="El terreno sube hacia el">
                    <select className={inputCls} value={t.direccion ?? 0} onChange={(e) => cambiar({ terreno: { ...t, direccion: Number(e.target.value) as DireccionPendiente } })}>
                      {DIRECCIONES.map((d) => <option key={d.v} value={d.v}>{d.l}</option>)}
                    </select>
                  </Field>
                  <Field label={`La loma empieza al ${Math.round((t.inicio ?? 0) * 100)}%`} hint="0% = desde el borde bajo. Antes de este punto el terreno es plano.">
                    <input type="range" min={0} max={0.9} step={0.05} value={t.inicio ?? 0} onChange={(e) => cambiar({ terreno: { ...t, inicio: Number(e.target.value) } })} className="w-full accent-[#17181a]" />
                  </Field>
                  <Field label={`La loma termina al ${Math.round((t.fin ?? 1) * 100)}%`}>
                    <input type="range" min={0.1} max={1} step={0.05} value={t.fin ?? 1} onChange={(e) => cambiar({ terreno: { ...t, fin: Number(e.target.value) } })} className="w-full accent-[#17181a]" />
                  </Field>
                </div>
              )}

              {t.modo === "puntos" && (
                <div className="mt-4 space-y-3">
                  <p className="rounded-[16px] bg-[#f7f7f8] p-3 text-[14px]">
                    <b>{t.puntos?.length || 0} puntos</b> de altura ({t.fuente || "Google Earth"}) · desnivel de {desnivelGE.toFixed(1)} m
                  </p>
                  {!s.origenUtm && ge && (
                    <Field label={`Girar las alturas: ${giro}°`} hint="Tu plano no tiene coordenadas UTM: las alturas se ubican al centro del terreno. Si la loma quedó en el lado equivocado, gíralas.">
                      <input type="range" min={-180} max={180} step={5} value={giro} onChange={(e) => { const g = Number(e.target.value); setGiro(g); aplicarAlturas(ge, g); }} className="w-full accent-[#17181a]" />
                    </Field>
                  )}
                  {!ge && <p className="text-[13px] text-[#5e6066]">Para ajustar la ubicación de las alturas, vuelve a subir el archivo de Google Earth.</p>}
                  <button type="button" onClick={() => kmzRef.current?.click()} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#17181a]/5 px-4 text-[13px] font-medium hover:bg-[#17181a]/10">
                    <UploadCloud className="size-4" /> Subir otro archivo de Google Earth
                  </button>
                </div>
              )}
              {t.modo !== "puntos" && (
                <p className="mt-3 text-[12px] text-[#8b8d93]">
                  Google Earth: marca puntos en el terreno con la altura en el nombre (ej. 812), guárdalos en una carpeta como KMZ y súbelo aquí.
                </p>
              )}
            </section>

            {/* 4. Lotes */}
            <section className={card}>
              <p className="text-[15px] font-medium">4. Precio y estado de cada lote</p>
              {s.lotes.length === 0 ? (
                <p className="mt-2 text-[14px] text-[#5e6066]">Aparecerán aquí cuando subas el plano.</p>
              ) : (
                <>
                  <div className="mt-3 flex flex-wrap items-end gap-2">
                    <div className="w-40">
                      <Field label={`Precio por m² (${s.moneda === "USD" ? "US$" : "S/"})`}>
                        <input className={inputCls} value={pm2} onChange={(e) => setPm2(e.target.value)} inputMode="decimal" placeholder="350" />
                      </Field>
                    </div>
                    <button type="button" onClick={() => aplicarPm2(true)} className="min-h-11 rounded-full bg-[#17181a]/5 px-4 text-[13px] font-medium hover:bg-[#17181a]/10">Aplicar a disponibles</button>
                    <button type="button" onClick={() => aplicarPm2(false)} className="min-h-11 rounded-full bg-[#17181a]/5 px-4 text-[13px] font-medium hover:bg-[#17181a]/10">A todos</button>
                  </div>
                  <p className="mt-2 text-[12px] text-[#8b8d93]">La nota interna (ej. nombre de quien separó) solo la ves tú: nunca sale en la web.</p>
                  <div className="mt-3 max-h-[60vh] overflow-auto rounded-[16px] ring-1 ring-[#17181a]/8">
                    <table className="w-full min-w-[620px] text-[13px]">
                      <thead className="sticky top-0 z-10 bg-[#f7f7f8] text-left text-[12px] text-[#5e6066]">
                        <tr>
                          <th className="px-3 py-2 font-medium">Lote</th>
                          <th className="px-3 py-2 font-medium">Área · medidas</th>
                          <th className="px-3 py-2 font-medium">Precio</th>
                          <th className="px-3 py-2 font-medium">Estado</th>
                          <th className="px-3 py-2 font-medium">Nota interna</th>
                        </tr>
                      </thead>
                      <tbody>
                        {s.lotes.map((l) => (
                          <tr
                            key={l.id}
                            ref={(el) => { if (el) filas.current.set(l.id, el); else filas.current.delete(l.id); }}
                            className={`border-t border-[#17181a]/6 ${sel === l.id ? "bg-[#fff4e8]" : ""}`}
                          >
                            <td className="px-3 py-1.5">
                              <button type="button" onClick={() => setSel(l.id)} className="flex items-center gap-2 font-medium">
                                <span className="size-2.5 rounded-full" style={{ background: ESTADO_META[l.estado].color }} />
                                {l.mz}-{l.lt}
                              </button>
                            </td>
                            <td className="whitespace-nowrap px-3 py-1.5 tabular-nums text-[#5e6066]">
                              {l.area.toFixed(2)} m² · {l.frente.toFixed(2)}×{l.fondo.toFixed(2)}
                            </td>
                            <td className="px-3 py-1.5">
                              <input
                                className="h-9 w-28 rounded-xl bg-white px-2.5 tabular-nums outline-none ring-1 ring-[#17181a]/12 focus:ring-2 focus:ring-[#17181a]"
                                value={l.precio ?? ""}
                                inputMode="decimal"
                                placeholder="Consultar"
                                onFocus={() => setSel(l.id)}
                                onChange={(e) => { const v = e.target.value.replace(/[^\d.]/g, ""); cambiarLote(l.id, { precio: v ? Number(v) : null }); }}
                              />
                            </td>
                            <td className="px-3 py-1.5">
                              <select
                                className="h-9 rounded-xl bg-white px-2 outline-none ring-1 ring-[#17181a]/12 focus:ring-2 focus:ring-[#17181a]"
                                value={l.estado}
                                onFocus={() => setSel(l.id)}
                                onChange={(e) => cambiarLote(l.id, { estado: e.target.value as EstadoLote })}
                              >
                                {ESTADOS.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
                              </select>
                            </td>
                            <td className="px-3 py-1.5">
                              <input
                                className="h-9 w-40 rounded-xl bg-white px-2.5 outline-none ring-1 ring-[#17181a]/12 focus:ring-2 focus:ring-[#17181a]"
                                value={l.nota || ""}
                                maxLength={300}
                                onChange={(e) => cambiarLote(l.id, { nota: e.target.value })}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="mt-2 text-[12px] text-[#8b8d93] tabular-nums">
                    Total en venta (disponibles): {formatoPrecio(s.lotes.filter((l) => l.estado === "disponible").reduce((a, l) => a + (l.precio || 0), 0), s.moneda)}
                  </p>
                </>
              )}
            </section>

            {slug && (
              <button type="button" onClick={eliminar} className="inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-[13px] font-medium text-red-700 hover:bg-red-50">
                <Trash2 className="size-4" /> Eliminar showroom
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
