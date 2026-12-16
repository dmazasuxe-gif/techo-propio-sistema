"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle, CheckCircle2, FileUp, Layers, Loader2, MapPinned, Plus, Search, Trash2, UserX, X,
} from "lucide-react";
import type { Beneficiario } from "@/app/types";
import {
  analizarDxf, convertirAnalisis, leerArchivoDxf, normalizeLt, normalizeMz, normalizeText, sameCentroPoblado,
  type CatastroGeo, type DxfAnalisis, type OpcionesConversion, type PlanoCatastral,
} from "@/lib/catastro";
import type { BaseLayer, MapPin } from "./CatastroMap";

const CatastroMap = dynamic(() => import("./CatastroMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center text-slate-400">
      <Loader2 className="size-5 animate-spin" />
    </div>
  ),
});

/* ───────────────────────── Utilidades ───────────────────────── */

function planName(fileName: string) {
  return fileName.replace(/\.dxf$/i, "").replace(/[_]+/g, " ").trim();
}
function guessCentro(fileName: string) {
  return planName(fileName)
    .replace(/^(PLANO\s+)?(CATASTRAL|PERIMETRICO|DE\s+LOTIZACION|LOTIZACION|TRAZADO)\s*/i, "")
    .replace(/\s*SECTOR\s*\d+.*$/i, "")
    .trim();
}

const card = "rounded-[24px] border border-slate-800 bg-slate-900";
const btnPrimary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white px-5 text-[14px] font-medium text-slate-950 transition-colors hover:bg-slate-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50";
const btnGhost =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white/[0.06] px-4 text-[14px] font-medium text-slate-200 transition-colors hover:bg-white/10";
const inputCls =
  "w-full min-h-11 rounded-2xl border border-slate-800 bg-slate-950 px-4 text-[15px] text-white outline-none transition-colors placeholder:text-slate-600 focus:border-sky-400";

/* ───────────────────────── Asistente para subir un plano ───────────────────────── */

function UploadWizard({ onClose, onSaved }: { onClose: () => void; onSaved: (p: PlanoCatastral) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [step, setStep] = useState<"pick" | "reading" | "config">("pick");
  const [error, setError] = useState<string | null>(null);
  const [analisis, setAnalisis] = useState<DxfAnalisis | null>(null);
  const [nombre, setNombre] = useState("");
  const [centro, setCentro] = useState("");
  const [distrito, setDistrito] = useState("");
  const [opts, setOpts] = useState<OpcionesConversion | null>(null);
  const [saving, setSaving] = useState(false);

  const result = useMemo(() => {
    if (!analisis || !opts || !opts.capaLotes || !opts.capaNumeros || !opts.capaManzanas || !opts.capaEtiquetasMz) return null;
    try {
      return { ...convertirAnalisis(analisis, opts), fail: null as string | null };
    } catch (e) {
      return { geo: null, avisos: [], fail: (e as Error).message };
    }
  }, [analisis, opts]);

  const handleFile = async (file: File) => {
    setError(null);
    if (/\.dwg$/i.test(file.name)) {
      setError("Los archivos DWG no se pueden leer en la web. En AutoCAD usa Guardar como → DXF y sube ese archivo.");
      return;
    }
    if (!/\.dxf$/i.test(file.name)) {
      setError("Sube un archivo .dxf (en AutoCAD: Guardar como → DXF).");
      return;
    }
    if (file.size > 60 * 1024 * 1024) {
      setError("El archivo pesa más de 60 MB. Borra capas que no sean del catastro (membrete, cotas) y vuelve a guardarlo.");
      return;
    }
    setFileName(file.name);
    setStep("reading");
    // deja que se pinte el estado "Leyendo…" antes del trabajo pesado
    await new Promise((r) => setTimeout(r, 60));
    try {
      const text = await leerArchivoDxf(file);
      const a = await analizarDxf(text);
      setAnalisis(a);
      setNombre(planName(file.name));
      setCentro(guessCentro(file.name));
      setOpts({
        capaLotes: a.sugerido.lotes,
        capaNumeros: a.sugerido.numeros,
        capaManzanas: a.sugerido.manzanas,
        capaEtiquetasMz: a.sugerido.etiquetasMz,
        capaCalles: a.sugerido.calles,
        utmZone: 18,
      });
      setStep("config");
    } catch (e) {
      setError(`No se pudo leer el plano: ${(e as Error).message}`);
      setStep("pick");
    }
  };

  const save = async () => {
    if (!result?.geo || !centro.trim() || !nombre.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/planos-catastrales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre: nombre.trim(),
          centro_poblado: centro.trim(),
          distrito: distrito.trim() || null,
          utm_zona: result.geo.utmZone ?? null,
          geojson: result.geo,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo guardar");
      onSaved({ ...data, geojson: result.geo });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const polyLayers = analisis?.layers.filter((l) => l.polys > 0) || [];
  const textLayers = analisis?.layers.filter((l) => l.texts > 0) || [];
  const layerSelect = (label: string, key: keyof OpcionesConversion, list: typeof polyLayers, kind: "polys" | "texts", optional = false) => (
    <label className="block">
      <span className="mb-1.5 block text-[13px] text-slate-400">{label}</span>
      <select
        className={inputCls}
        value={(opts?.[key] as string) || ""}
        onChange={(e) => setOpts((o) => (o ? { ...o, [key]: e.target.value } : o))}
      >
        <option value="">{optional ? "— Ninguna —" : "— Elegir capa —"}</option>
        {list.map((l) => (
          <option key={l.name} value={l.name}>
            {l.name} ({kind === "polys" ? `${l.polys} polígonos` : `${l.texts} textos`})
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Agregar plano catastral">
      <div className="max-h-[92svh] w-full max-w-3xl overflow-y-auto rounded-t-[28px] border border-slate-800 bg-slate-950 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-[28px] sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[22px] font-medium tracking-[-0.02em] text-white">Agregar plano catastral</h2>
            <p className="mt-1 text-[14px] text-slate-400">El sistema lo convierte en mapa: lotes, manzanas y calles.</p>
          </div>
          <button onClick={onClose} className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-slate-300 hover:bg-white/10" aria-label="Cerrar">
            <X className="size-4" />
          </button>
        </div>

        {error && (
          <p role="alert" className="mt-5 flex items-start gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-[14px] text-rose-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {error}
          </p>
        )}

        {step === "pick" && (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="mt-6 flex w-full flex-col items-center justify-center gap-3 rounded-[24px] border border-dashed border-slate-700 bg-slate-900 px-6 py-12 text-center transition-colors hover:border-sky-400"
          >
            <span className="flex size-12 items-center justify-center rounded-full bg-white/[0.06] text-white"><FileUp className="size-5" /></span>
            <span className="text-[16px] font-medium text-white">Elegir archivo DXF</span>
            <span className="max-w-sm text-[13px] text-slate-400">
              ¿Tienes un DWG? Ábrelo en AutoCAD y usa <b className="text-slate-200">Guardar como → DXF</b>.
            </span>
          </button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept=".dxf,.dwg"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
            e.target.value = "";
          }}
        />

        {step === "reading" && (
          <div className="mt-6 flex items-center gap-3 rounded-[24px] bg-slate-900 p-6 text-slate-300">
            <Loader2 className="size-5 animate-spin" /> Leyendo {fileName}… (los planos grandes tardan unos segundos)
          </div>
        )}

        {step === "config" && analisis && opts && (
          <div className="mt-6 space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="mb-1.5 block text-[13px] text-slate-400">Nombre del plano</span>
                <input className={inputCls} value={nombre} onChange={(e) => setNombre(e.target.value)} />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[13px] text-slate-400">Centro poblado *</span>
                <input className={inputCls} value={centro} onChange={(e) => setCentro(e.target.value)} placeholder="Shucshuyacu" />
                <span className="mt-1 block text-[12px] text-slate-500">Debe coincidir con el “Centro poblado” de las fichas de los beneficiarios.</span>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[13px] text-slate-400">Distrito</span>
                <input className={inputCls} value={distrito} onChange={(e) => setDistrito(e.target.value)} placeholder="Jepelacio" />
              </label>
            </div>

            <details className="rounded-[20px] border border-slate-800 bg-slate-900 p-4" open={!result?.geo}>
              <summary className="flex cursor-pointer items-center gap-2 text-[14px] font-medium text-white">
                <Layers className="size-4" /> Capas del plano {result?.geo ? "(detectadas automáticamente)" : "(elige cuáles usar)"}
              </summary>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {layerSelect("Lotes (polígonos)", "capaLotes", polyLayers, "polys")}
                {layerSelect("Números de lote (textos)", "capaNumeros", textLayers, "texts")}
                {layerSelect("Manzanas (polígonos)", "capaManzanas", polyLayers, "polys")}
                {layerSelect("Nombres de manzana (textos)", "capaEtiquetasMz", textLayers, "texts")}
                {layerSelect("Nombres de calles (opcional)", "capaCalles", textLayers, "texts", true)}
                {analisis.pareceUtm && (
                  <label className="block">
                    <span className="mb-1.5 block text-[13px] text-slate-400">Zona UTM (WGS84, Sur)</span>
                    <select className={inputCls} value={opts.utmZone} onChange={(e) => setOpts({ ...opts, utmZone: Number(e.target.value) })}>
                      <option value={17}>17 Sur (costa norte)</option>
                      <option value={18}>18 Sur (San Martín, mayor parte del Perú)</option>
                      <option value={19}>19 Sur (sur-este)</option>
                    </select>
                  </label>
                )}
              </div>
            </details>

            {!analisis.pareceUtm && (
              <p className="flex items-start gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-[13px] text-amber-200">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                Este plano no tiene coordenadas UTM: se verá como plano (sin foto satelital).
              </p>
            )}

            {result?.fail && (
              <p className="flex items-start gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-[14px] text-rose-200">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {result.fail}
              </p>
            )}

            {result?.geo && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2 text-[13px]">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1.5 font-medium text-emerald-300">
                    <CheckCircle2 className="size-3.5" /> {result.geo.lotes.length} lotes
                  </span>
                  <span className="rounded-full bg-white/[0.06] px-3 py-1.5 font-medium text-slate-200">{result.geo.manzanas.length} manzanas</span>
                  <span className="rounded-full bg-white/[0.06] px-3 py-1.5 font-medium text-slate-200">{result.geo.calles.length} calles</span>
                </div>
                {result.avisos.map((a, i) => (
                  <p key={i} className="flex items-start gap-2 text-[13px] text-amber-200">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {a}
                  </p>
                ))}
                <div className="h-[300px] overflow-hidden rounded-[20px] border border-slate-800">
                  <CatastroMap geo={result.geo} pins={[]} base={result.geo.crs === "utm" ? "satelite" : "plano"} />
                </div>
              </div>
            )}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" className={btnGhost} onClick={() => { setStep("pick"); setAnalisis(null); }}>
                Elegir otro archivo
              </button>
              <button type="button" className={btnPrimary} disabled={!result?.geo || !centro.trim() || !nombre.trim() || saving} onClick={save}>
                {saving ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
                {saving ? "Guardando…" : "Guardar plano"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ───────────────────────── Vista principal ───────────────────────── */

export default function UbicacionesView({
  beneficiarios,
  onOpenBeneficiary,
}: {
  beneficiarios: Beneficiario[];
  onOpenBeneficiary: (id: string) => void;
}) {
  const [planos, setPlanos] = useState<PlanoCatastral[]>([]);
  const [loading, setLoading] = useState(true);
  const [tableMissing, setTableMissing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [geos, setGeos] = useState<Record<string, CatastroGeo>>({});
  const [showWizard, setShowWizard] = useState(false);
  const [base, setBase] = useState<BaseLayer>("satelite");
  const [query, setQuery] = useState("");
  const [focus, setFocus] = useState<{ key: string; n: number } | null>(null);
  const geo = activeId ? geos[activeId] || null : null;
  const geoLoading = !!activeId && !geos[activeId];

  const fetchList = useCallback(async () => {
    try {
      const res = await fetch("/api/planos-catastrales");
      const data = await res.json();
      if (res.status === 503 && data.code === "TABLE_MISSING") {
        setTableMissing(true);
        setPlanos([]);
        return;
      }
      if (!res.ok) throw new Error(data.error || "No se pudieron cargar los planos");
      setTableMissing(false);
      setLoadError(null);
      setPlanos(data);
      setActiveId((cur) => cur || data[0]?.id || null);
    } catch (e) {
      setLoadError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadList = () => {
    setLoading(true);
    fetchList();
  };

  useEffect(() => {
    // primera carga (en una microtarea, fuera del render)
    Promise.resolve().then(fetchList);
  }, [fetchList]);

  // Cargar la geometría del plano elegido (una vez; luego queda en memoria)
  useEffect(() => {
    if (!activeId || geos[activeId]) return;
    let cancelled = false;
    fetch(`/api/planos-catastrales?id=${encodeURIComponent(activeId)}`)
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (cancelled) return;
        if (!ok || !d?.geojson) throw new Error(d?.error || "No se pudo abrir el plano");
        setGeos((g) => ({ ...g, [activeId]: d.geojson }));
      })
      .catch((e) => !cancelled && setLoadError((e as Error).message));
    return () => { cancelled = true; };
  }, [activeId, geos]);

  const plano = planos.find((p) => p.id === activeId) || null;

  // Cruce: beneficiarios del centro poblado ↔ lotes del plano
  const cruce = useMemo(() => {
    if (!plano || !geo) return { pins: [] as MapPin[], ubicados: [] as (Beneficiario & { key: string })[], sinUbicar: [] as { b: Beneficiario; motivo: string }[] };
    const lotes = new Map(geo.lotes.map((l) => [`${l.mz}-${l.lt}`, l]));
    const delCentro = beneficiarios.filter((b) => sameCentroPoblado(b.centroPoblado, plano.centro_poblado));
    const pinMap = new Map<string, MapPin>();
    const ubicados: (Beneficiario & { key: string })[] = [];
    const sinUbicar: { b: Beneficiario; motivo: string }[] = [];
    for (const b of delCentro) {
      const mz = normalizeMz(b.manzana);
      const lt = normalizeLt(b.lote);
      if (!mz || !lt) { sinUbicar.push({ b, motivo: "Falta manzana o lote en su ficha" }); continue; }
      const key = `${mz}-${lt}`;
      const lot = lotes.get(key);
      if (!lot) { sinUbicar.push({ b, motivo: `Mz ${mz} Lt ${lt} no existe en el plano` }); continue; }
      ubicados.push({ ...b, key });
      const pin = pinMap.get(key) || { key, mz, lt, lat: lot.c[0], lng: lot.c[1], personas: [] };
      pin.personas.push({ id: b.id, nombre: b.postulante || "Sin nombre", estado: String(b.estado || ""), dni: b.dniPostulante });
      pinMap.set(key, pin);
    }
    ubicados.sort((x, y) => (x.postulante || "").localeCompare(y.postulante || ""));
    return { pins: [...pinMap.values()], ubicados, sinUbicar };
  }, [plano, geo, beneficiarios]);

  // Buscador: por nombre, DNI o "9-15" / "mz 9 lt 15"
  const resultados = useMemo(() => {
    const q = query.trim();
    if (!q || !geo) return [];
    const mzLt = q.match(/^(?:mz\.?\s*)?([0-9]+[a-z]?)\s*(?:[-/ ]|\s*lt\.?\s*|\s*lote\s*)\s*([0-9]+[a-z]?)$/i);
    if (mzLt) {
      const key = `${normalizeMz(mzLt[1])}-${normalizeLt(mzLt[2])}`;
      const lot = geo.lotes.find((l) => `${l.mz}-${l.lt}` === key);
      return lot ? [{ key, label: `Manzana ${lot.mz} · Lote ${lot.lt}`, sub: cruce.pins.find((p) => p.key === key)?.personas.map((p) => p.nombre).join(", ") || "Libre" }] : [];
    }
    const nq = normalizeText(q);
    return cruce.ubicados
      .filter((b) => normalizeText(b.postulante).includes(nq) || (b.dniPostulante || "").includes(q))
      .slice(0, 8)
      .map((b) => ({ key: b.key, label: b.postulante, sub: `Mz ${b.key.replace("-", " · Lt ")}` }));
  }, [query, geo, cruce]);

  const mapBoxRef = useRef<HTMLDivElement>(null);
  const goTo = (key: string) => {
    setFocus((f) => ({ key, n: (f?.n || 0) + 1 }));
    // en el celular el panel está debajo del mapa: subir para verlo
    const box = mapBoxRef.current;
    if (box && box.getBoundingClientRect().top < 0 || (box && box.getBoundingClientRect().bottom > window.innerHeight)) {
      box?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const removePlano = async (p: PlanoCatastral) => {
    if (!confirm(`¿Eliminar el plano "${p.nombre}"? Los beneficiarios no se borran.`)) return;
    const res = await fetch(`/api/planos-catastrales?id=${encodeURIComponent(p.id)}`, { method: "DELETE" });
    if (!res.ok) { alert("No se pudo eliminar el plano."); return; }
    setGeos((g) => { const n = { ...g }; delete n[p.id]; return n; });
    setPlanos((list) => list.filter((x) => x.id !== p.id));
    setActiveId((cur) => (cur === p.id ? planos.find((x) => x.id !== p.id)?.id || null : cur));
  };

  /* ── Estados vacíos y errores ── */
  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-slate-400">
        <Loader2 className="size-5 animate-spin" />
      </div>
    );
  }

  if (tableMissing) {
    return (
      <div className={`${card} mx-auto max-w-2xl p-8`}>
        <span className="flex size-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-300"><AlertTriangle className="size-5" /></span>
        <h2 className="mt-4 text-[22px] font-medium tracking-[-0.02em] text-white">Falta un paso en Supabase</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-slate-400">
          Para guardar planos hay que crear una tabla una sola vez. En Supabase abre <b className="text-slate-200">SQL Editor</b>, pega el
          contenido del archivo <code className="rounded bg-white/[0.06] px-1.5 py-0.5 text-slate-200">supabase/planos_catastrales.sql</code> y pulsa Run.
        </p>
        <button className={`${btnPrimary} mt-6`} onClick={loadList}>Ya lo ejecuté, reintentar</button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-4">
      {/* Planos disponibles */}
      <div className="flex flex-wrap items-center gap-2">
        {planos.map((p) => (
          <button
            key={p.id}
            onClick={() => setActiveId(p.id)}
            className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[14px] font-medium transition-colors ${
              p.id === activeId ? "bg-white text-slate-950" : "bg-white/[0.06] text-slate-300 hover:bg-white/10 hover:text-white"
            }`}
          >
            <MapPinned className="size-4" />
            {p.centro_poblado}
            {p.resumen?.lotes ? <span className={p.id === activeId ? "text-slate-500" : "text-slate-500"}>· {p.resumen.lotes} lotes</span> : null}
          </button>
        ))}
        <button className={btnGhost} onClick={() => setShowWizard(true)}>
          <Plus className="size-4" /> Agregar plano
        </button>
      </div>

      {loadError && (
        <p role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-[14px] text-rose-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {loadError}
        </p>
      )}

      {planos.length === 0 ? (
        <div className={`${card} mx-auto max-w-2xl p-8 text-center`}>
          <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-white/[0.06] text-white"><MapPinned className="size-6" /></span>
          <h2 className="mt-4 text-[24px] font-medium tracking-[-0.02em] text-white">Aún no hay planos catastrales</h2>
          <p className="mx-auto mt-2 max-w-md text-[15px] leading-relaxed text-slate-400">
            Sube el plano catastral de un centro poblado (DXF) y el sistema lo convertirá en un mapa con cada lote y el nombre de tus beneficiarios.
          </p>
          <button className={`${btnPrimary} mt-6`} onClick={() => setShowWizard(true)}>
            <Plus className="size-4" /> Agregar plano catastral
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          {/* Mapa */}
          <div ref={mapBoxRef} className={`${card} relative scroll-mt-20 overflow-hidden xl:col-span-9`}>
            <div className="h-[62svh] min-h-[420px] xl:h-[calc(100svh-210px)]">
              {geo && !geoLoading ? (
                <CatastroMap
                  geo={geo}
                  pins={cruce.pins}
                  base={geo.crs === "local" ? "plano" : base}
                  focusKey={focus?.key}
                  focusNonce={focus?.n}
                  onOpenBeneficiary={onOpenBeneficiary}
                />
              ) : (
                <div className="flex h-full items-center justify-center text-slate-400"><Loader2 className="size-5 animate-spin" /></div>
              )}
            </div>
            {geo?.crs !== "local" && (
              <div className="absolute left-3 top-3 z-[500] flex gap-1 rounded-full border border-slate-800 bg-slate-950/90 p-1">
                {(["satelite", "mapa", "plano"] as BaseLayer[]).map((k) => (
                  <button
                    key={k}
                    onClick={() => setBase(k)}
                    className={`min-h-9 rounded-full px-3 text-[13px] font-medium transition-colors ${base === k ? "bg-white text-slate-950" : "text-slate-300 hover:text-white"}`}
                  >
                    {k === "satelite" ? "Satélite" : k === "mapa" ? "Mapa" : "Plano"}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Panel lateral */}
          <aside className="space-y-4 xl:col-span-3">
            {plano && (
              <div className={`${card} p-5`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[18px] font-medium tracking-[-0.015em] text-white">{plano.centro_poblado}</p>
                    <p className="truncate text-[13px] text-slate-500">{plano.nombre}{plano.distrito ? ` · ${plano.distrito}` : ""}</p>
                  </div>
                  <button onClick={() => removePlano(plano)} className="flex size-9 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-rose-500/10 hover:text-rose-300" aria-label="Eliminar plano">
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-2xl bg-white/[0.04] p-3">
                    <dt className="text-[12px] text-slate-500">Lotes</dt>
                    <dd className="text-[20px] font-medium tabular-nums text-white">{geo?.lotes.length ?? plano.resumen?.lotes ?? "—"}</dd>
                  </div>
                  <div className="rounded-2xl bg-white/[0.04] p-3">
                    <dt className="text-[12px] text-slate-500">Ubicados</dt>
                    <dd className="text-[20px] font-medium tabular-nums text-sky-400">{cruce.ubicados.length}</dd>
                  </div>
                  <div className="rounded-2xl bg-white/[0.04] p-3">
                    <dt className="text-[12px] text-slate-500">Sin ubicar</dt>
                    <dd className="text-[20px] font-medium tabular-nums text-white">{cruce.sinUbicar.length}</dd>
                  </div>
                </dl>
              </div>
            )}

            <div className={`${card} p-4`}>
              <label className="relative block">
                <span className="sr-only">Buscar</span>
                <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
                <input
                  className={`${inputCls} pl-10`}
                  placeholder="Nombre, DNI o 9-15"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              {query.trim() && (
                <ul className="mt-3 space-y-1">
                  {resultados.length === 0 && <li className="px-2 py-2 text-[13px] text-slate-500">Sin resultados</li>}
                  {resultados.map((r) => (
                    <li key={r.key + r.label}>
                      <button onClick={() => goTo(r.key)} className="w-full rounded-2xl px-3 py-2 text-left hover:bg-white/[0.05]">
                        <span className="block truncate text-[14px] font-medium text-white">{r.label}</span>
                        <span className="block truncate text-[12px] text-slate-500">{r.sub}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className={`${card} p-4`}>
              <p className="px-1 text-[13px] font-medium text-slate-300">Inscritos en el plano ({cruce.ubicados.length})</p>
              {cruce.ubicados.length === 0 ? (
                <p className="mt-2 px-1 text-[13px] leading-relaxed text-slate-500">
                  Ningún beneficiario con centro poblado “{plano?.centro_poblado}” tiene una manzana y lote que exista en este plano.
                </p>
              ) : (
                <ul className="mt-2 max-h-[260px] space-y-0.5 overflow-y-auto">
                  {cruce.ubicados.map((b) => (
                    <li key={b.id}>
                      <button onClick={() => goTo(b.key)} className="flex w-full items-center justify-between gap-2 rounded-2xl px-3 py-2 text-left hover:bg-white/[0.05]">
                        <span className="truncate text-[14px] text-white">{b.postulante}</span>
                        <span className="shrink-0 text-[12px] tabular-nums text-slate-500">Mz {b.key.replace("-", " · Lt ")}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {cruce.sinUbicar.length > 0 && (
              <div className={`${card} p-4`}>
                <p className="flex items-center gap-2 px-1 text-[13px] font-medium text-amber-200">
                  <UserX className="size-4" /> Sin ubicar ({cruce.sinUbicar.length})
                </p>
                <ul className="mt-2 max-h-[220px] space-y-0.5 overflow-y-auto">
                  {cruce.sinUbicar.map(({ b, motivo }) => (
                    <li key={b.id}>
                      <button onClick={() => onOpenBeneficiary(b.id)} className="w-full rounded-2xl px-3 py-2 text-left hover:bg-white/[0.05]">
                        <span className="block truncate text-[14px] text-white">{b.postulante}</span>
                        <span className="block truncate text-[12px] text-slate-500">{motivo}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </aside>
        </div>
      )}

      {showWizard && (
        <UploadWizard
          onClose={() => setShowWizard(false)}
          onSaved={(p) => {
            if (p.geojson) setGeos((g) => ({ ...g, [p.id]: p.geojson! }));
            setPlanos((list) => [{ ...p, geojson: undefined }, ...list]);
            setActiveId(p.id);
            setShowWizard(false);
          }}
        />
      )}
    </div>
  );
}
