"use client";

import React, { useState, useEffect } from "react";
import { Beneficiario } from "../types";
import { UBIGEO_PERU } from "../constants/ubigeoPeru";
import { getExpedienteStatusBadge } from "@/lib/status-helper";
import { printHtmlDocument } from "@/lib/print-document";
import { conTextoNotas, textoNotas } from "@/lib/notas";
import { fotosDelPredio, fotoParaPdf } from "@/lib/fotos-ficha";
import {
  ArrowLeft, Save, ShieldCheck, Download,
  User, MapPin, FolderCheck, Ruler, FileText, ChevronDown, UserPlus
} from "lucide-react";

interface BeneficiaryFichaProps {
  beneficiario: Beneficiario;
  onSave: (data: Beneficiario) => void;
  onBack: () => void;
}

export default function BeneficiaryFicha({ beneficiario, onSave, onBack }: BeneficiaryFichaProps) {
  const [form, setForm] = useState<Beneficiario>({ ...beneficiario });

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setForm({ ...beneficiario });
  }, [beneficiario]);

  const departamentosList = Object.keys(UBIGEO_PERU);
  const provinciasObj = UBIGEO_PERU[form.departamento] || {};
  const provinciasList = Object.keys(provinciasObj);
  const distritosList = provinciasObj[form.provincia] || [];

  const handleDepartamentoChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selectedDep = e.target.value;
    const provs = UBIGEO_PERU[selectedDep] || {};
    const firstProv = Object.keys(provs)[0] || "";
    const dists = provs[firstProv] || [];
    const firstDist = dists[0] || "";
    setForm(prev => ({ ...prev, departamento: selectedDep, provincia: firstProv, distrito: firstDist }));
  };

  const handleProvinciaChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selectedProv = e.target.value;
    const dists = provinciasObj[selectedProv] || [];
    const firstDist = dists[0] || "";
    setForm(prev => ({ ...prev, provincia: selectedProv, distrito: firstDist }));
  };

  const updateFullName = (nom: string, pat: string, mat: string) => {
    const full = `${nom} ${pat} ${mat}`.trim();
    setForm(prev => ({ ...prev, postulante: full }));
  };

  const updateConyugeFullName = (nom: string, pat: string, mat: string) => {
    const full = `${nom} ${pat} ${mat}`.trim();
    setForm(prev => ({ ...prev, conyuge: full }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const fullDir = `${form.calle || ""} Mz ${form.manzana || ""} Lt ${form.lote || ""}`.trim();
    const finalDir = fullDir || form.direccion || `Distrito de ${form.distrito}`;
    const fullPostulante = `${form.nombres || ""} ${form.apellidoPaterno || ""} ${form.apellidoMaterno || ""}`.trim() || form.postulante;
    onSave({ ...form, postulante: fullPostulante, direccion: finalDir, expediente: form.distrito || form.expediente || "" });
  };

  // ── PDF / Print handler ────────────────────────────────────────────────────
  const [generandoPdf, setGenerandoPdf] = useState(false);
  const handleDownloadPDF = async () => {
    if (generandoPdf) return;
    setGenerandoPdf(true);
    try {
      await generarPdf();
    } finally {
      setGenerandoPdf(false);
    }
  };

  const generarPdf = async () => {
    // Escapa el texto para que nombres con & < > no rompan el documento
    const e = (v: unknown) =>
      v === undefined || v === null || String(v).trim() === ""
        ? "—"
        : String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
    const f = form as Beneficiario & Record<string, unknown>;
    const observaciones = textoNotas(form.notas).trim();
    const familia = (form.cargaFamiliar || []).filter((c) => c && (c.nombres || c.apellidos || c.dni));
    // Fotos del terreno / vivienda: se incrustan en la ficha para que el papel muestre si las tiene
    const fotosDoc = fotosDelPredio(form.documentos);
    const fotos = (await Promise.all(fotosDoc.map(async (d) => ({ doc: d, src: await fotoParaPdf(d.url!) }))))
      .filter((f): f is { doc: typeof fotosDoc[number]; src: string } => !!f.src);
    const figura = (f: (typeof fotos)[number], i: number) => `
        <figure class="foto" data-pdf-keep>
          <img src="${f.src}" alt="Foto ${i + 1}"/>
          <figcaption>Foto ${i + 1}${f.doc.fecha ? ` · ${e(f.doc.fecha)}` : ""}</figcaption>
        </figure>`;
    // El título va pegado a la primera fila de fotos para que no quede solo al final de una página
    const fotosHtml = fotos.length ? `
  <div class="section fotos-section">
    <div data-pdf-keep>
      <div class="section-title">📷 Fotografías del Predio / Vivienda (${fotos.length})</div>
      <div class="section-body" style="padding-bottom:${fotos.length > 2 ? "0" : "12px"}">
        <div class="fotos-grid">${fotos.slice(0, 2).map((f, i) => figura(f, i)).join("")}</div>
      </div>
    </div>
    ${fotos.length > 2 ? `
    <div class="section-body" style="padding-top:10px">
      <div class="fotos-grid">${fotos.slice(2).map((f, i) => figura(f, i + 2)).join("")}</div>
    </div>` : ""}
  </div>` : "";
    const printContent = `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8"/>
  <title>Ficha Beneficiario - ${e(form.postulante)}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    @page { size: A4 portrait; margin: 18mm 15mm; }
    body { font-family: 'Segoe UI', Arial, sans-serif; background: #fff; color: #1e293b; font-size: 11px; }

    .header { background: linear-gradient(135deg, #0f172a 0%, #1e3a5f 100%); color: #fff; padding: 20px 24px; border-radius: 8px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-start; }
    .header-title h1 { font-size: 17px; font-weight: 900; margin-bottom: 2px; letter-spacing: -0.3px; }
    .header-title p { font-size: 10px; opacity: 0.7; }
    .exp-badge { background: rgba(56,189,248,0.2); border: 1px solid rgba(56,189,248,0.4); color: #7dd3fc; font-size: 9px; font-weight: 700; padding: 3px 8px; border-radius: 5px; font-family: monospace; letter-spacing: 0.5px; }
    .status-badge { font-size: 10px; font-weight: 700; padding: 4px 10px; border-radius: 20px; border: 1px solid; }
    .status-revision { background: rgba(255,255,255,0.12); color: #e2e8f0; border-color: rgba(255,255,255,0.35); }
    .status-inscrito { background: rgba(234,179,8,0.15); color: #fde68a; border-color: rgba(234,179,8,0.4); }
    .status-elegible { background: rgba(34,197,94,0.15); color: #bbf7d0; border-color: rgba(34,197,94,0.4); }
    .status-noelegible { background: rgba(239,68,68,0.15); color: #fecaca; border-color: rgba(239,68,68,0.4); }
    .status-codigo { background: rgba(168,85,247,0.15); color: #e9d5ff; border-color: rgba(168,85,247,0.4); }
    .status-aprobado { background: rgba(59,130,246,0.15); color: #bfdbfe; border-color: rgba(59,130,246,0.4); }
    .status-default { background: rgba(255,255,255,0.12); color: #e2e8f0; border-color: rgba(255,255,255,0.35); }

    .section { margin-bottom: 14px; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; }
    .section-title { background: #f8fafc; padding: 7px 14px; font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.8px; border-bottom: 1px solid #e2e8f0; color: #475569; }
    .section-body { padding: 12px 14px; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 8px; }
    .grid-3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; margin-bottom: 8px; }
    .grid-4 { display: grid; grid-template-columns: 1fr 1fr 1fr 1fr; gap: 10px; margin-bottom: 8px; }
    .field { display: flex; flex-direction: column; gap: 2px; }
    .field label { font-size: 9px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; }
    .field value { display: block; font-size: 11px; font-weight: 600; color: #1e293b; padding: 4px 0; border-bottom: 1px solid #e2e8f0; min-height: 21px; overflow-wrap: anywhere; }
    .grid-5 { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; margin-bottom: 8px; }
    table.fam { width: 100%; border-collapse: collapse; text-align: left; font-size: 10px; }
    table.fam th { padding: 8px 14px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; color: #475569; font-size: 9px; text-transform: uppercase; letter-spacing: 0.4px; }
    table.fam td { padding: 8px 14px; border-bottom: 1px solid #f1f5f9; }
    .field.mono value { font-family: monospace; }

    .footer { margin-top: 20px; border-top: 1px solid #e2e8f0; padding-top: 10px; display: flex; justify-content: space-between; align-items: center; }
    .footer-left { font-size: 9px; color: #94a3b8; }
    .footer-right { font-size: 9px; color: #94a3b8; }
    .sign-area { display: grid; grid-template-columns: 1fr 1fr; gap: 60px; margin-top: 56px; padding: 0 20px; }
    .sign-line { border-top: 1px solid #334155; padding-top: 6px; text-align: center; font-size: 9px; color: #64748b; }
    .notes-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 5px; padding: 8px 10px; min-height: 40px; font-size: 11px; color: #475569; }
    .fotos-badge { font-size: 9px; font-weight: 700; padding: 3px 8px; border-radius: 5px; }
    .fotos-si { background: rgba(34,197,94,0.18); color: #bbf7d0; border: 1px solid rgba(34,197,94,0.45); }
    .fotos-no { background: rgba(255,255,255,0.1); color: #cbd5e1; border: 1px solid rgba(255,255,255,0.3); }
    .fotos-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .foto { border: 1px solid #e2e8f0; border-radius: 6px; overflow: hidden; background: #f8fafc; }
    .foto { text-align: center; }
    .foto img { display: block; max-width: 100%; max-height: 300px; margin: 0 auto; }
    .foto figcaption { padding: 4px 8px; font-size: 9px; color: #64748b; font-weight: 600; }
    .watermark { display: none; position: fixed; bottom: 30mm; left: 50%; transform: translateX(-50%); font-size: 60px; color: rgba(15,23,42,0.035); font-weight: 900; white-space: nowrap; pointer-events: none; z-index: 0; }
  </style>
</head>
<body>
  <div class="watermark">TECHO PROPIO</div>

  <div class="header">
    <div class="header-title">
      <h1>🏠 Ficha del Beneficiario — Techo Propio</h1>
      <p>Programa Construcción en Sitio Propio (CSP) — Constructora Maza Quiroz</p>
    </div>
    <div style="text-align:right;display:flex;flex-direction:column;gap:6px;align-items:flex-end">
      <div class="exp-badge">📋 EXP: ${e(form.id)}</div>
      ${getStatusHtmlClass(form.estado)}
      <span class="fotos-badge ${fotos.length ? "fotos-si" : "fotos-no"}">${fotos.length ? `📷 Con fotos del predio (${fotos.length})` : "Sin fotos del predio"}</span>
      <span style="font-size:9px;opacity:0.6">Emitido: ${new Date().toLocaleDateString("es-PE", { day: "2-digit", month: "long", year: "numeric" })}</span>
    </div>
  </div>

  <div class="section">
    <div class="section-title">👤 Datos del Postulante</div>
    <div class="section-body">
      <div class="grid-2">
        <div class="field">
          <label>Nombres y Apellidos del Postulante</label>
          <value style="font-size:13px;font-weight:900;border-bottom:2px solid #3b82f6;padding-bottom:3px">${e(form.postulante)}</value>
        </div>
        <div class="field mono">
          <label>DNI del Postulante</label>
          <value>${e(form.dniPostulante)}</value>
        </div>
      </div>
      <div class="grid-4">
        <div class="field"><label>Nombres</label><value>${e(form.nombres)}</value></div>
        <div class="field"><label>Apellido Paterno</label><value>${e(form.apellidoPaterno)}</value></div>
        <div class="field"><label>Apellido Materno</label><value>${e(form.apellidoMaterno)}</value></div>
        <div class="field mono"><label>Fecha de Nacimiento</label><value>${e(form.fechaNacimiento)}</value></div>
      </div>
      <div class="grid-4">
        <div class="field"><label>Sexo</label><value>${e(form.sexo)}</value></div>
        <div class="field"><label>Estado Civil</label><value>${e(form.estadoCivil)}</value></div>
        <div class="field mono"><label>Teléfono / Celular</label><value>${e(form.celular)}</value></div>
        <div class="field"><label>Programa</label><value>${e(form.programa || "CSP")}</value></div>
      </div>
    </div>
  </div>

  <div class="section">
    <div class="section-title">👥 Carga Familiar / Integrantes</div>
    <div class="section-body" style="padding:0">
      ${familia.length > 0 ? `
      <table class="fam">
        <thead><tr><th>Parentesco</th><th>Nombres y Apellidos</th><th>DNI</th><th>F. Nacimiento</th></tr></thead>
        <tbody>
          ${familia.map((c) => `
          <tr>
            <td>${e(c.parentesco)}</td>
            <td style="font-weight:600">${e(`${c.nombres || ""} ${c.apellidos || ""}`.trim())}</td>
            <td style="font-family:monospace">${e(c.dni)}</td>
            <td style="font-family:monospace">${e(c.fechaNacimiento)}</td>
          </tr>`).join("")}
        </tbody>
      </table>` : form.conyuge || form.dniConyuge ? `
      <table class="fam">
        <thead><tr><th>Parentesco</th><th>Nombres y Apellidos</th><th>DNI</th><th>F. Nacimiento</th></tr></thead>
        <tbody><tr>
          <td>Cónyuge / Conviviente</td>
          <td style="font-weight:600">${e(form.conyuge)}</td>
          <td style="font-family:monospace">${e(form.dniConyuge)}</td>
          <td style="font-family:monospace">${e(form.fechaNacimientoConyuge)}</td>
        </tr></tbody>
      </table>` : `<p style="padding:12px 14px;color:#94a3b8">Sin integrantes registrados.</p>`}
    </div>
  </div>

  <div class="section">
    <div class="section-title">📍 Ubicación del Predio — UBIGEO Perú</div>
    <div class="section-body">
      <div class="grid-3">
        <div class="field"><label>Departamento</label><value>${e(form.departamento)}</value></div>
        <div class="field"><label>Provincia</label><value>${e(form.provincia)}</value></div>
        <div class="field"><label>Distrito</label><value>${e(form.distrito)}</value></div>
      </div>
      <div class="grid-3">
        <div class="field"><label>Centro Poblado</label><value>${e(f.centroPoblado)}</value></div>
        <div class="field"><label>Barrio / Sector</label><value>${e(f.barrioSector)}</value></div>
        <div class="field"><label>Jr. / Av. / Calle</label><value>${e(f.calle)}</value></div>
      </div>
      <div class="grid-4">
        <div class="field"><label>Manzana (Mz.)</label><value>${e(form.manzana)}</value></div>
        <div class="field"><label>Lote (Lt.)</label><value>${e(form.lote)}</value></div>
        <div class="field mono"><label>Coordenada X (Este UTM)</label><value>${e(form.coordenadaX)}</value></div>
        <div class="field mono"><label>Coordenada Y (Norte UTM)</label><value>${e(form.coordenadaY)}</value></div>
      </div>
      <div class="grid-3">
        <div class="field mono"><label>Partida Registral SUNARP</label><value>${e(form.partidaElectronica)}</value></div>
        <div class="field mono"><label>N° Licencia de Construcción</label><value>${e(form.licenciaConstruccion)}</value></div>
        <div class="field mono"><label>N° Conformidad de Obra</label><value>${e(form.conformidadObra)}</value></div>
      </div>
    </div>
  </div>

  <div class="section">
    <div class="section-title">📐 Área y Linderos del Terreno</div>
    <div class="section-body">
      <div class="grid-5">
        <div class="field"><label>Área Total (m²)</label><value>${e(form.areaTotal)}</value></div>
        <div class="field"><label>Por el Frente (m)</label><value>${e(form.porFrente)}</value></div>
        <div class="field"><label>Por la Derecha (m)</label><value>${e(form.porDerecha)}</value></div>
        <div class="field"><label>Por la Izquierda (m)</label><value>${e(form.porIzquierda)}</value></div>
        <div class="field"><label>Por el Fondo (m)</label><value>${e(form.porFondo)}</value></div>
      </div>
    </div>
  </div>

  ${observaciones ? `
  <div class="section">
    <div class="section-title">📝 Notas y Observaciones Técnicas</div>
    <div class="section-body">
      <div class="notes-box" style="white-space:pre-wrap">${e(observaciones)}</div>
    </div>
  </div>` : ""}

  ${fotosHtml}

  <div class="sign-area">
    <div class="sign-line">
      Firma del Postulante<br/>
      <strong>${e(form.postulante)}</strong><br/>
      DNI: ${e(form.dniPostulante)}
    </div>
    <div class="sign-line">
      Responsable Técnico<br/>
      Firma y Sello
    </div>
  </div>

  <div class="footer">
    <div class="footer-left">Sistema Techo Propio — Constructora Maza Quiroz &nbsp;|&nbsp; Generado el ${new Date().toLocaleString("es-PE")}</div>
    <div class="footer-right">Expediente: <strong>${e(form.id)}</strong></div>
  </div>

</body>
</html>`;

    await printHtmlDocument({
      title: `Ficha_Beneficiario_${(form.postulante || form.id || "Expediente").replace(/\s+/g, "_")}`,
      htmlContent: printContent,
    });
  };

  // Helper: map estado to HTML status badge
  function getStatusHtmlClass(estado: string): string {
    const norm = (estado || "").toLowerCase();
    let cls = "status-default";
    let label = estado || "Expediente en Revisión";
    if (norm.includes("revis")) { cls = "status-revision"; label = "Expediente en Revisión"; }
    else if (norm.includes("no elegible")) { cls = "status-noelegible"; label = "Expediente No Elegible"; }
    else if (norm.includes("elegible")) { cls = "status-elegible"; label = "Expediente Elegible"; }
    else if (norm.includes("inscri")) { cls = "status-inscrito"; label = "Expediente Inscrito"; }
    else if (norm.includes("codigo") || norm.includes("código")) { cls = "status-codigo"; label = "Expediente con Código de Proyecto"; }
    else if (norm.includes("aproba")) { cls = "status-aprobado"; label = "Expediente Aprobado"; }
    return `<span class="status-badge ${cls}">${label}</span>`;
  }

  const statusBadge = getExpedienteStatusBadge(form.estado);

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6 animate-in fade-in duration-200">

      {/* Action Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-4">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 text-sm text-slate-400 hover:text-white font-semibold transition"
        >
          <ArrowLeft className="w-4 h-4" /> Volver a Lista de Beneficiarios
        </button>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleDownloadPDF}
            disabled={generandoPdf}
            className="flex items-center gap-2 bg-emerald-700 hover:bg-emerald-600 active:bg-emerald-800 text-white text-sm font-bold px-4 py-2.5 rounded-xl shadow-lg shadow-emerald-700/25 transition"
          >
            <Download className="w-4 h-4" /> {generandoPdf ? "Generando PDF…" : "Descargar Ficha PDF"}
          </button>
        </div>
      </div>

      {/* Ficha Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-3xl bg-slate-900/80 border border-slate-800 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 shadow-md">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-sky-500/10 border border-sky-500/20 text-sky-400 text-xs font-bold font-mono mb-1">
              EXPEDIENTE: {form.id}
            </div>
            <h2 className="text-xl font-black text-white">Ficha del Beneficiario — Techo Propio</h2>
            <p className="text-xs text-slate-400">Formulario oficial CSP — Constructora Maza Quiroz</p>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Estado del Expediente</span>
          <span className={`text-xs font-bold px-4 py-2 rounded-full border ${statusBadge.colorClass} flex items-center gap-1.5`}>
            {statusBadge.label}
          </span>
          <span className="text-[10px] text-slate-600 italic">Cambiar desde: Bot de Telegram o Lista de Expedientes</span>
        </div>
      </div>

      <fieldset disabled className="space-y-6 opacity-90 pointer-events-none">
      {/* Section 1: Expediente & Identificación */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
          <FolderCheck className="w-4 h-4 text-sky-400" />
          <h2 className="text-xs font-black uppercase text-white tracking-wider">1. IDENTIFICACIÓN Y EXPEDIENTE</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="text-xs font-semibold text-slate-400">ID Expediente</label>
            <input
              type="text"
              disabled
              value={form.id}
              className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-sky-400 font-mono font-bold"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-400">Nombre de Grupo / Expediente</label>
            <input
              type="text"
              disabled
              value={form.distrito || form.expediente || ""}
              placeholder="Se llena al elegir el distrito"
              title="Se llena solo con el distrito del predio"
              className="w-full mt-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white uppercase font-bold placeholder:normal-case placeholder:font-normal placeholder:text-slate-600 cursor-not-allowed"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-400">Estado del Registro</label>
            <select
              value={form.estado}
              onChange={(e) => setForm({ ...form, estado: e.target.value as any })}
              className="w-full mt-1 bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl px-3.5 py-2.5 text-xs text-white font-semibold focus:outline-none transition"
            >
              {/* Si el estado viene de Excel/Telegram con otro nombre, se conserva tal cual */}
              {form.estado && !["Expediente en Revisión", "Expediente Inscrito", "Expediente Elegible", "Expediente No Elegible", "Expediente con Código de Proyecto", "Expediente Aprobado"].includes(form.estado) && (
                <option value={form.estado}>{form.estado}</option>
              )}
              <option value="Expediente en Revisión">Expediente en Revisión</option>
              <option value="Expediente Inscrito">Expediente Inscrito</option>
              <option value="Expediente Elegible">Expediente Elegible</option>
              <option value="Expediente No Elegible">Expediente No Elegible</option>
              <option value="Expediente con Código de Proyecto">Expediente con Código de Proyecto</option>
              <option value="Expediente Aprobado">Expediente Aprobado</option>
            </select>
          </div>
        </div>
      </div>

      {/* Section 2: Datos del Postulante */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
          <User className="w-4 h-4 text-sky-400" />
          <h2 className="text-xs font-black uppercase text-white tracking-wider">2. DATOS PERSONALES DEL POSTULANTE</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <label className="text-xs font-semibold text-slate-400">Nombres *</label>
            <input
              type="text"
              required
              value={form.nombres || ""}
              onChange={(e) => {
                const nom = e.target.value;
                setForm({ ...form, nombres: nom });
                updateFullName(nom, form.apellidoPaterno || "", form.apellidoMaterno || "");
              }}
              className="w-full mt-1 bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl px-3.5 py-2.5 text-xs text-white uppercase font-bold focus:outline-none transition"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-400">Apellido Paterno *</label>
            <input
              type="text"
              required
              value={form.apellidoPaterno || ""}
              onChange={(e) => {
                const pat = e.target.value;
                setForm({ ...form, apellidoPaterno: pat });
                updateFullName(form.nombres || "", pat, form.apellidoMaterno || "");
              }}
              className="w-full mt-1 bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl px-3.5 py-2.5 text-xs text-white uppercase font-bold focus:outline-none transition"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-400">Apellido Materno *</label>
            <input
              type="text"
              required
              value={form.apellidoMaterno || ""}
              onChange={(e) => {
                const mat = e.target.value;
                setForm({ ...form, apellidoMaterno: mat });
                updateFullName(form.nombres || "", form.apellidoPaterno || "", mat);
              }}
              className="w-full mt-1 bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl px-3.5 py-2.5 text-xs text-white uppercase font-bold focus:outline-none transition"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-400">DNI del Postulante *</label>
            <input
              type="text"
              required
              maxLength={8}
              value={form.dniPostulante}
              onChange={(e) => setForm({ ...form, dniPostulante: e.target.value.replace(/\D/g, '') })}
              className="w-full mt-1 bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono font-bold focus:outline-none transition"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          <div>
            <label className="text-xs font-semibold text-slate-400">Fecha de Nacimiento</label>
            <input
              type="text"
              placeholder="DD/MM/AAAA"
              value={form.fechaNacimiento || ""}
              onChange={(e) => setForm({ ...form, fechaNacimiento: e.target.value })}
              className="w-full mt-1 bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono focus:outline-none transition"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-400">Celular / Teléfono</label>
            <input
              type="text"
              value={form.celular}
              onChange={(e) => setForm({ ...form, celular: e.target.value })}
              className="w-full mt-1 bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono focus:outline-none transition"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-400">Estado Civil</label>
            <select
              value={form.estadoCivil || "Soltero/a"}
              onChange={(e) => setForm({ ...form, estadoCivil: e.target.value })}
              className="w-full mt-1 bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none transition font-semibold"
            >
              <option value="Soltero/a">Soltero/a</option>
              <option value="Casado/a">Casado/a</option>
              <option value="Conviviente">Conviviente</option>
              <option value="Divorciado/a">Divorciado/a</option>
              <option value="Viudo/a">Viudo/a</option>
            </select>
          </div>
        </div>
      </div>

      {/* Section 3: Carga Familiar / Cónyuge */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-sky-400" />
            <h2 className="text-xs font-black uppercase text-white tracking-wider">3. CARGA FAMILIAR / CÓNYUGE</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              const nuevaCarga = form.cargaFamiliar ? [...form.cargaFamiliar] : [];
              nuevaCarga.push({
                id: Math.random().toString(36).substring(7),
                parentesco: "Cónyuge / Conviviente",
                nombres: "",
                apellidos: "",
                dni: "",
                fechaNacimiento: ""
              });
              setForm({ ...form, cargaFamiliar: nuevaCarga });
            }}
            className="bg-sky-500 hover:bg-sky-400 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1 shadow-lg shadow-sky-500/20"
          >
            + Agregar integrante
          </button>
        </div>

        <p className="text-[10px] text-slate-500 font-medium">
          Incluye cónyuge o conviviente, hijos, hermanos, padres o abuelos que dependan del postulante.
        </p>

        {(form.cargaFamiliar || []).length > 0 && (
          <div className="space-y-3">
            {(form.cargaFamiliar || []).map((integrante, index) => (
              <div key={integrante.id || `integrante-${index}`} className="grid grid-cols-1 sm:grid-cols-12 gap-3 p-4 rounded-xl bg-slate-950 border border-slate-800 relative group animate-in fade-in">
                
                <div className="sm:col-span-2">
                  <label className="text-[10px] font-semibold text-slate-400 block mb-1">Parentesco</label>
                  <select
                    value={integrante.parentesco}
                    onChange={(e) => {
                      const newCarga = [...(form.cargaFamiliar || [])];
                      newCarga[index].parentesco = e.target.value;
                      setForm({ ...form, cargaFamiliar: newCarga });
                    }}
                    className="w-full bg-slate-900 border border-slate-800 focus:border-sky-500 rounded-lg px-2 py-2 text-xs text-white focus:outline-none"
                  >
                    <option value="Cónyuge / Conviviente">Cónyuge / Conviviente</option>
                    <option value="Esposo o Esposa">Esposo o Esposa</option>
                    <option value="Mamá">Mamá</option>
                    <option value="Papá">Papá</option>
                    <option value="Hijo o Hija">Hijo o Hija</option>
                    <option value="Hermano o Hermana">Hermano o Hermana</option>
                    <option value="Nieto o Nieta">Nieto o Nieta</option>
                    <option value="Abuelo o Abuela">Abuelo o Abuela</option>
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label className="text-[10px] font-semibold text-slate-400 block mb-1">Nombres</label>
                  <input
                    type="text"
                    value={integrante.nombres}
                    onChange={(e) => {
                      const newCarga = [...(form.cargaFamiliar || [])];
                      newCarga[index].nombres = e.target.value;
                      setForm({ ...form, cargaFamiliar: newCarga });
                    }}
                    className="w-full bg-slate-900 border border-slate-800 focus:border-sky-500 rounded-lg px-2 py-2 text-xs text-white uppercase focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="text-[10px] font-semibold text-slate-400 block mb-1">Apellidos</label>
                  <input
                    type="text"
                    value={integrante.apellidos}
                    onChange={(e) => {
                      const newCarga = [...(form.cargaFamiliar || [])];
                      newCarga[index].apellidos = e.target.value;
                      setForm({ ...form, cargaFamiliar: newCarga });
                    }}
                    className="w-full bg-slate-900 border border-slate-800 focus:border-sky-500 rounded-lg px-2 py-2 text-xs text-white uppercase focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="text-[10px] font-semibold text-slate-400 block mb-1">DNI</label>
                  <input
                    type="text"
                    maxLength={8}
                    value={integrante.dni}
                    onChange={(e) => {
                      const newCarga = [...(form.cargaFamiliar || [])];
                      newCarga[index].dni = e.target.value.replace(/\D/g, '');
                      setForm({ ...form, cargaFamiliar: newCarga });
                    }}
                    className="w-full bg-slate-900 border border-slate-800 focus:border-sky-500 rounded-lg px-2 py-2 text-xs text-white font-mono focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="text-[10px] font-semibold text-slate-400 block mb-1">F. Nacimiento (DD/MM/AAAA)</label>
                  <input
                    type="text"
                    value={integrante.fechaNacimiento || ""}
                    onChange={(e) => {
                      const newCarga = [...(form.cargaFamiliar || [])];
                      newCarga[index].fechaNacimiento = e.target.value;
                      setForm({ ...form, cargaFamiliar: newCarga });
                    }}
                    className="w-full bg-slate-900 border border-slate-800 focus:border-sky-500 rounded-lg px-2 py-2 text-xs text-white font-mono focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-1 relative flex flex-col justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      const newCarga = [...(form.cargaFamiliar || [])];
                      newCarga.splice(index, 1);
                      setForm({ ...form, cargaFamiliar: newCarga });
                    }}
                    className="w-full bg-red-950/50 hover:bg-red-900/80 text-red-400 border border-red-900/50 hover:border-red-500/50 rounded-lg py-2 text-[10px] font-bold transition flex items-center justify-center gap-1"
                  >
                    Eliminar
                  </button>
                </div>

              </div>
            ))}
          </div>
        )}
      </div>

      {/* Section 4: Ubicación UBIGEO */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
          <MapPin className="w-4 h-4 text-sky-400" />
          <h2 className="text-xs font-black uppercase text-white tracking-wider">4. UBICACIÓN GEOGRÁFICA DEL PREDIO (UBIGEO NACIONAL)</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="text-xs font-bold text-sky-400">1. DEPARTAMENTO *</label>
            <div className="relative mt-1">
              <select
                value={form.departamento}
                onChange={handleDepartamentoChange}
                className="w-full bg-slate-950 border border-sky-500/50 focus:border-sky-400 rounded-xl px-3.5 py-2.5 text-xs text-white font-bold appearance-none focus:outline-none transition shadow-md shadow-sky-500/10"
              >
                {departamentosList.map(dep => (
                  <option key={dep} value={dep}>{dep}</option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-sky-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
          <div>
            <label className="text-xs font-bold text-sky-400">2. PROVINCIA *</label>
            <div className="relative mt-1">
              <select
                value={form.provincia}
                onChange={handleProvinciaChange}
                className="w-full bg-slate-950 border border-sky-500/50 focus:border-sky-400 rounded-xl px-3.5 py-2.5 text-xs text-white font-bold appearance-none focus:outline-none transition shadow-md shadow-sky-500/10"
              >
                {provinciasList.map(prov => (
                  <option key={prov} value={prov}>{prov}</option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-sky-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
          <div>
            <label className="text-xs font-bold text-sky-400">3. DISTRITO *</label>
            <div className="relative mt-1">
              <select
                value={form.distrito}
                onChange={(e) => setForm({ ...form, distrito: e.target.value })}
                className="w-full bg-slate-950 border border-sky-500/50 focus:border-sky-400 rounded-xl px-3.5 py-2.5 text-xs text-white font-bold appearance-none focus:outline-none transition shadow-md shadow-sky-500/10"
              >
                {distritosList.map(dist => (
                  <option key={dist} value={dist}>{dist}</option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-sky-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-2">
          <div>
            <label className="text-xs font-semibold text-slate-400">Centro Poblado</label>
            <input
              type="text"
              value={(form as any).centroPoblado || ""}
              onChange={(e) => setForm({ ...form, centroPoblado: e.target.value } as any)}
              className="w-full mt-1 bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none transition"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-400">Barrio / Sector</label>
            <input
              type="text"
              value={(form as any).barrioSector || ""}
              onChange={(e) => setForm({ ...form, barrioSector: e.target.value } as any)}
              className="w-full mt-1 bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none transition"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-400">Jr. / Av. / Calle</label>
            <input
              type="text"
              value={(form as any).calle || ""}
              onChange={(e) => setForm({ ...form, calle: e.target.value } as any)}
              className="w-full mt-1 bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none transition"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-400">Partida Registral SUNARP</label>
            <input
              type="text"
              value={(form as any).partidaElectronica || ""}
              onChange={(e) => setForm({ ...form, partidaElectronica: e.target.value } as any)}
              className="w-full mt-1 bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono focus:outline-none transition"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div>
            <label className="text-xs font-semibold text-slate-400">N° Licencia de Construcción</label>
            <input
              type="text"
              value={(form as any).licenciaConstruccion || ""}
              onChange={(e) => setForm({ ...form, licenciaConstruccion: e.target.value } as any)}
              placeholder="Ej. LC-2026-001234"
              className="w-full mt-1 bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono focus:outline-none transition"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-400">N° Conformidad de Obra</label>
            <input
              type="text"
              value={(form as any).conformidadObra || ""}
              onChange={(e) => setForm({ ...form, conformidadObra: e.target.value } as any)}
              placeholder="Ej. CO-2026-005678"
              className="w-full mt-1 bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono focus:outline-none transition"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-2">
          <div>
            <label className="text-xs font-semibold text-slate-400">Manzana (Mz.)</label>
            <input
              type="text"
              value={(form as any).manzana || ""}
              onChange={(e) => setForm({ ...form, manzana: e.target.value } as any)}
              className="w-full mt-1 bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl px-3.5 py-2.5 text-xs text-white uppercase focus:outline-none transition"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-400">Lote (Lt.)</label>
            <input
              type="text"
              value={(form as any).lote || ""}
              onChange={(e) => setForm({ ...form, lote: e.target.value } as any)}
              className="w-full mt-1 bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl px-3.5 py-2.5 text-xs text-white uppercase focus:outline-none transition"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-sky-400">Coordenada X (Este UTM)</label>
            <input
              type="text"
              value={form.coordenadaX || ""}
              onChange={(e) => setForm({ ...form, coordenadaX: e.target.value })}
              className="w-full mt-1 bg-slate-950 border border-sky-500/40 focus:border-sky-400 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono font-bold focus:outline-none transition shadow-sm"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-sky-400">Coordenada Y (Norte UTM)</label>
            <input
              type="text"
              value={form.coordenadaY || ""}
              onChange={(e) => setForm({ ...form, coordenadaY: e.target.value })}
              className="w-full mt-1 bg-slate-950 border border-sky-500/40 focus:border-sky-400 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono font-bold focus:outline-none transition shadow-sm"
            />
          </div>
        </div>
      </div>

      {/* Section 6: Área y Linderos */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
          <Ruler className="w-4 h-4 text-sky-400" />
          <h2 className="text-xs font-black uppercase text-white tracking-wider">6. ÁREA Y LINDEROS (M2 Y METROS LINEALES)</h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
          <div>
            <label className="text-xs font-semibold text-slate-400">Área Total (m²)</label>
            <input
              type="text"
              value={(form as any).areaTotal || ""}
              onChange={(e) => setForm({ ...form, areaTotal: e.target.value } as any)}
              className="w-full mt-1 bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono font-bold focus:outline-none transition"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-400">Por el Frente (m)</label>
            <input
              type="text"
              value={(form as any).porFrente || ""}
              onChange={(e) => setForm({ ...form, porFrente: e.target.value } as any)}
              className="w-full mt-1 bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono focus:outline-none transition"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-400">Por la Derecha (m)</label>
            <input
              type="text"
              value={(form as any).porDerecha || ""}
              onChange={(e) => setForm({ ...form, porDerecha: e.target.value } as any)}
              className="w-full mt-1 bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono focus:outline-none transition"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-400">Por la Izquierda (m)</label>
            <input
              type="text"
              value={form.porIzquierda || ""}
              onChange={(e) => setForm({ ...form, porIzquierda: e.target.value })}
              className="w-full mt-1 bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono focus:outline-none transition"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-400">Por el Fondo (m)</label>
            <input
              type="text"
              value={(form as any).porFondo || ""}
              onChange={(e) => setForm({ ...form, porFondo: e.target.value } as any)}
              className="w-full mt-1 bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono focus:outline-none transition"
            />
          </div>
        </div>
      </div>

      {/* Section 5: Notas y Observaciones */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
          <FileText className="w-4 h-4 text-sky-400" />
          <h2 className="text-xs font-black uppercase text-white tracking-wider">5. NOTAS Y OBSERVACIONES</h2>
        </div>
        <div>
          <textarea
            rows={3}
            value={textoNotas(form.notas)}
            onChange={(e) => setForm((prev) => ({ ...prev, notas: conTextoNotas(prev.notas, e.target.value) }))}
            placeholder="Observaciones técnicas sobre el expediente..."
            className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-2xl p-4 text-xs text-white focus:outline-none transition"
          />
        </div>
      </div>
      </fieldset>

      {/* Submit Row */}
      <div className="flex items-center justify-end gap-3 pt-2 pb-8">
        <button
          type="button"
          onClick={handleDownloadPDF}
            disabled={generandoPdf}
          className="flex items-center gap-2 bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-bold px-5 py-3 rounded-2xl shadow-lg shadow-emerald-700/25 transition"
        >
          <Download className="w-4 h-4" /> {generandoPdf ? "Generando PDF…" : "Descargar Ficha PDF"}
        </button>
      </div>

    </div>
  );
}
