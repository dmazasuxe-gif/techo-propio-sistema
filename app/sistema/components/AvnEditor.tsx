"use client";

import React, { useRef, useState } from "react";
import {
  ArrowDown, ArrowUp, Box, ExternalLink, FileText, ImageIcon, Link2, Loader2, PlayCircle, Plus, Trash2, UploadCloud,
} from "lucide-react";
import ShowroomManager from "./ShowroomManager";
import { supabase } from "@/lib/supabase";
import type { AvnProject, AvnResource, AvnResourceType, AvnSection } from "@/lib/landing_db";

/* Editor de la sección "Proyectos AVN" (Adquisición de Vivienda Nueva).
   Todo lo que se cambia aquí se publica con el botón "Publicar Cambios". */

const TYPE_OPTIONS: { value: AvnResourceType; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { value: "pdf", label: "PDF", icon: FileText },
  { value: "image", label: "Imagen", icon: ImageIcon },
  { value: "video", label: "Video", icon: PlayCircle },
  { value: "link", label: "Enlace", icon: Link2 },
];

const ACCEPT: Record<AvnResourceType, string> = {
  pdf: ".pdf",
  image: ".png,.jpg,.jpeg,.webp",
  video: ".mp4,.webm,.mov",
  link: ".pdf,.png,.jpg,.jpeg,.webp,.mp4,.webm,.mov",
};

async function uploadAvnFile(file: File): Promise<string> {
  const signRes = await fetch("/api/storage/signed-upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fileName: file.name, purpose: "avn" }),
  });
  const signed = await signRes.json();
  if (!signRes.ok) throw new Error(signed.error || "No se pudo preparar la subida");
  const { error } = await supabase.storage
    .from(signed.bucket || "modelos-3d")
    .uploadToSignedUrl(signed.path, signed.token, file, { cacheControl: "3600" });
  if (error) throw new Error(error.message);
  return signed.publicUrl as string;
}

function UploadButton({ accept, onUploaded, label = "Subir archivo" }: { accept: string; onUploaded: (url: string) => void; label?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.click()}
        disabled={busy}
        className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full bg-[#17181a] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#2a2b2e] disabled:opacity-60"
      >
        {busy ? <Loader2 className="size-4 animate-spin" /> : <UploadCloud className="size-4" />}
        {busy ? "Subiendo…" : label}
      </button>
      <input
        ref={ref}
        type="file"
        accept={accept}
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          setBusy(true);
          try {
            onUploaded(await uploadAvnFile(file));
          } catch (err) {
            alert(
              `No se pudo subir el archivo: ${(err as Error).message}.\n\nSi es un video pesado, súbelo a YouTube o Facebook y pega aquí el enlace.`
            );
          } finally {
            setBusy(false);
            if (ref.current) ref.current.value = "";
          }
        }}
      />
    </>
  );
}

const inputCls =
  "w-full min-h-11 rounded-2xl bg-white px-4 text-[15px] text-[#17181a] outline-none ring-1 ring-[#17181a]/12 transition-shadow placeholder:text-[#8b8d93] focus:ring-2 focus:ring-[#17181a]";
const labelCls = "mb-1.5 block text-[13px] font-medium text-[#5e6066]";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className={labelCls}>{label}</span>
      {children}
    </label>
  );
}

const EMPTY_PROJECT: AvnProject = {
  title: "Nuevo proyecto de vivienda",
  status: "Próximamente",
  location: "",
  desc: "",
  image: "",
  resources: [],
};

export default function AvnEditor({ avn, onChange }: { avn: AvnSection; onChange: (next: AvnSection) => void }) {
  const set = (patch: Partial<AvnSection>) => onChange({ ...avn, ...patch });
  const setProject = (i: number, patch: Partial<AvnProject>) =>
    set({ projects: avn.projects.map((p, idx) => (idx === i ? { ...p, ...patch } : p)) });
  const moveProject = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= avn.projects.length) return;
    const list = [...avn.projects];
    [list[i], list[j]] = [list[j], list[i]];
    set({ projects: list });
  };
  const [showroomDe, setShowroomDe] = useState<number | null>(null);
  const setResource = (pi: number, ri: number, patch: Partial<AvnResource>) =>
    setProject(pi, { resources: avn.projects[pi].resources.map((r, idx) => (idx === ri ? { ...r, ...patch } : r)) });

  return (
    <section className="w-full bg-[#f7f7f8] px-4 py-16 text-[#17181a] md:px-8" id="cms-avn" style={{ fontFamily: "var(--font-inter)" }}>
      <div className="mx-auto max-w-[1100px]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 rounded-full bg-[#17181a]/5 px-3 py-1.5 text-[12px] font-semibold uppercase tracking-[0.06em]">
            <span className="size-1.5 rounded-full bg-[#b85c1b]" /> Sección: Proyectos AVN
          </span>
          <span className="text-[13px] text-[#5e6066]">Reemplaza a “El Estándar”. Se publica con “Publicar Cambios”.</span>
        </div>

        {/* Textos de la sección */}
        <div className="mt-6 grid grid-cols-1 gap-4 rounded-[28px] bg-white p-6 md:grid-cols-2">
          <Field label="Texto del botón en el menú">
            <input className={inputCls} value={avn.navLabel || ""} onChange={(e) => set({ navLabel: e.target.value })} placeholder="Proyectos AVN" />
          </Field>
          <Field label="Etiqueta (chip)">
            <input className={inputCls} value={avn.badgeText} onChange={(e) => set({ badgeText: e.target.value })} placeholder="Vivienda nueva" />
          </Field>
          <div className="md:col-span-2">
            <Field label="Título">
              <input className={inputCls} value={avn.title} onChange={(e) => set({ title: e.target.value })} />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="Descripción">
              <textarea className={`${inputCls} min-h-24 py-3`} value={avn.subtitle} onChange={(e) => set({ subtitle: e.target.value })} />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="Mensaje cuando aún no hay proyectos">
              <textarea className={`${inputCls} min-h-20 py-3`} value={avn.emptyText || ""} onChange={(e) => set({ emptyText: e.target.value })} />
            </Field>
          </div>
        </div>

        {/* Proyectos */}
        <div className="mt-8 flex items-center justify-between gap-3">
          <h3 className="text-[24px] font-medium tracking-[-0.02em]">Proyectos ({avn.projects.length})</h3>
          <button
            type="button"
            onClick={() => set({ projects: [...avn.projects, { ...EMPTY_PROJECT, resources: [] }] })}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#17181a] px-5 text-[14px] font-medium text-white transition-colors hover:bg-[#2a2b2e]"
          >
            <Plus className="size-4" /> Agregar proyecto
          </button>
        </div>

        {avn.projects.length === 0 && (
          <p className="mt-4 rounded-[24px] bg-white p-6 text-[15px] text-[#5e6066]">
            Todavía no hay proyectos. Mientras tanto, la web muestra el mensaje de “aún no hay proyectos” con un botón de WhatsApp.
          </p>
        )}

        <div className="mt-4 space-y-4">
          {avn.projects.map((p, pi) => (
            <div key={pi} className="rounded-[28px] bg-white p-6">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[#5e6066]">Proyecto {pi + 1}</p>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => moveProject(pi, -1)} disabled={pi === 0} className="flex size-10 items-center justify-center rounded-full hover:bg-[#17181a]/5 disabled:opacity-30" aria-label="Subir proyecto">
                    <ArrowUp className="size-4" />
                  </button>
                  <button type="button" onClick={() => moveProject(pi, 1)} disabled={pi === avn.projects.length - 1} className="flex size-10 items-center justify-center rounded-full hover:bg-[#17181a]/5 disabled:opacity-30" aria-label="Bajar proyecto">
                    <ArrowDown className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm(`¿Eliminar el proyecto "${p.title}"?`)) set({ projects: avn.projects.filter((_, idx) => idx !== pi) });
                    }}
                    className="flex size-10 items-center justify-center rounded-full text-red-700 hover:bg-red-50"
                    aria-label="Eliminar proyecto"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
                {/* Foto */}
                <div className="lg:col-span-4">
                  <span className={labelCls}>Foto principal</span>
                  <div className="relative aspect-[4/3] overflow-hidden rounded-[20px] bg-[#17181a]/5">
                    {p.image ? (
                      <img src={p.image} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[#8b8d93]"><ImageIcon className="size-8" /></div>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <UploadButton accept={ACCEPT.image} label="Subir foto" onUploaded={(url) => setProject(pi, { image: url })} />
                    {p.image && (
                      <button type="button" onClick={() => setProject(pi, { image: "" })} className="text-[13px] font-medium text-[#5e6066] underline underline-offset-4">
                        Quitar
                      </button>
                    )}
                  </div>
                </div>

                {/* Datos */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-8">
                  <div className="sm:col-span-2">
                    <Field label="Nombre del proyecto">
                      <input className={inputCls} value={p.title} onChange={(e) => setProject(pi, { title: e.target.value })} />
                    </Field>
                  </div>
                  <Field label="Estado (etiqueta sobre la foto)">
                    <input className={inputCls} value={p.status || ""} onChange={(e) => setProject(pi, { status: e.target.value })} placeholder="Próximamente / En venta" />
                  </Field>
                  <Field label="Ubicación">
                    <input className={inputCls} value={p.location || ""} onChange={(e) => setProject(pi, { location: e.target.value })} placeholder="Tarapoto, San Martín" />
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label="Descripción">
                      <textarea className={`${inputCls} min-h-28 py-3`} value={p.desc} onChange={(e) => setProject(pi, { desc: e.target.value })} />
                    </Field>
                  </div>
                </div>
              </div>

              {/* Showroom 3D */}
              <div className="mt-6 flex flex-col gap-3 rounded-[20px] bg-[#17181a] p-4 text-white sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-white/10"><Box className="size-5" /></span>
                  <div>
                    <p className="text-[15px] font-medium">Showroom 3D de la lotización</p>
                    <p className="text-[13px] text-white/65">
                      {p.showroomSlug ? "Activo: los visitantes ven el botón “Ver showroom 3D”." : "Sube el plano DXF y muestra cada lote con su precio y estado."}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {p.showroomSlug && (
                    <a href={`/showroom/${p.showroomSlug}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-full bg-white/10 px-4 text-[13px] font-medium hover:bg-white/20">
                      <ExternalLink className="size-4" /> Ver
                    </a>
                  )}
                  <button type="button" onClick={() => setShowroomDe(pi)} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-white px-4 text-[13px] font-medium text-[#17181a] hover:bg-white/90">
                    {p.showroomSlug ? "Editar lotes y terreno" : "Crear showroom 3D"}
                  </button>
                </div>
              </div>

              {/* Archivos y enlaces */}
              <div className="mt-6 border-t border-[#17181a]/10 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[15px] font-medium">Archivos y enlaces ({p.resources.length})</p>
                  <button
                    type="button"
                    onClick={() => setProject(pi, { resources: [...p.resources, { label: "", url: "", type: "pdf" }] })}
                    className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#17181a]/5 px-4 text-[13px] font-medium transition-colors hover:bg-[#17181a]/10"
                  >
                    <Plus className="size-4" /> Agregar archivo o enlace
                  </button>
                </div>
                <p className="mt-1 text-[13px] text-[#5e6066]">
                  Sube un PDF, imagen o video, o pega un enlace (YouTube, Facebook, Google Drive…). Al tocarlo, el visitante lo abre en otra pestaña.
                </p>

                <div className="mt-4 space-y-3">
                  {p.resources.map((r, ri) => (
                    <div key={ri} className="grid grid-cols-1 gap-3 rounded-[20px] bg-[#f7f7f8] p-4 md:grid-cols-12 md:items-end">
                      <div className="md:col-span-2">
                        <Field label="Tipo">
                          <select className={inputCls} value={r.type} onChange={(e) => setResource(pi, ri, { type: e.target.value as AvnResourceType })}>
                            {TYPE_OPTIONS.map((o) => (
                              <option key={o.value} value={o.value}>{o.label}</option>
                            ))}
                          </select>
                        </Field>
                      </div>
                      <div className="md:col-span-3">
                        <Field label="Texto del botón">
                          <input className={inputCls} value={r.label} onChange={(e) => setResource(pi, ri, { label: e.target.value })} placeholder="Ver planos" />
                        </Field>
                      </div>
                      <div className="md:col-span-5">
                        <Field label="Enlace (o sube un archivo)">
                          <input className={inputCls} value={r.url} onChange={(e) => setResource(pi, ri, { url: e.target.value.trim() })} placeholder="https://…" inputMode="url" />
                        </Field>
                      </div>
                      <div className="flex items-center gap-2 md:col-span-2 md:justify-end">
                        <UploadButton accept={ACCEPT[r.type]} label="Subir" onUploaded={(url) => setResource(pi, ri, { url })} />
                        <button
                          type="button"
                          onClick={() => setProject(pi, { resources: p.resources.filter((_, idx) => idx !== ri) })}
                          className="flex size-10 shrink-0 items-center justify-center rounded-full text-red-700 hover:bg-red-50"
                          aria-label="Quitar archivo"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {showroomDe !== null && avn.projects[showroomDe] && (
        <ShowroomManager
          slug={avn.projects[showroomDe].showroomSlug}
          nombreProyecto={avn.projects[showroomDe].title}
          ubicacionProyecto={avn.projects[showroomDe].location}
          onGuardado={(slug) => {
            const nuevo = avn.projects[showroomDe].showroomSlug !== slug;
            setProject(showroomDe, { showroomSlug: slug });
            alert(
              nuevo
                ? "Showroom guardado. Pulsa “Publicar Cambios” para que aparezca el botón “Ver showroom 3D” en tu página."
                : "Showroom guardado. Los cambios ya se ven en la web."
            );
          }}
          onEliminado={() => { setProject(showroomDe, { showroomSlug: undefined }); setShowroomDe(null); alert("Showroom eliminado. Pulsa “Publicar Cambios” para quitar el botón de la página."); }}
          onCerrar={() => setShowroomDe(null)}
        />
      )}
    </section>
  );
}
