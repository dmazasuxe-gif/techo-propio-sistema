"use client";

import React, { useEffect, useState, useRef, useMemo } from "react";
import { DocumentoContable } from "../types";
import confetti from "canvas-confetti";
import { armarConcepto, leerFactura, simboloMoneda } from "@/lib/factura";
import {
  Receipt,
  FileText,
  Search,
  Loader2,
  Trash2,
  Sparkles,
  UploadCloud,
  Plus,
  X,
  CheckCircle2,
  ExternalLink,
  Calendar,
  Building2,
  Eye,
  AlertCircle,
  TrendingUp,
  Bell,
  Clock,
  Send,
  AlertTriangle,
  Check,
  RotateCcw,
  CalendarDays,
  Pencil,
  Download,
  ChevronDown,
} from "lucide-react";

/** Día fijo de cada mes para entregar las facturas al contador */
export interface ConfigContabilidad { diaEntrega: number | null; diasAviso: number }
const CONFIG_LOCAL = "tp-config-contabilidad";

function parseFechaDoc(fecha?: string): Date | null {
  if (!fecha) return null;
  const parts = fecha.includes("-") ? fecha.split("-") : fecha.split("/");
  let d: Date;
  if (parts.length === 3) {
    d = parts[0].length === 4
      ? new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
      : new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
  } else d = new Date(fecha);
  return isNaN(d.getTime()) ? null : d;
}

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Primera fecha con el día de entrega (ej. todos los 20) a partir de "desde". Meses cortos: último día. */
function proximaEntrega(desde: Date, dia: number): Date {
  const d = new Date(desde.getFullYear(), desde.getMonth(), 1);
  for (let i = 0; i < 3; i++) {
    const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const cand = new Date(d.getFullYear(), d.getMonth(), Math.min(dia, ultimo));
    if (cand >= new Date(desde.getFullYear(), desde.getMonth(), desde.getDate())) return cand;
    d.setMonth(d.getMonth() + 1);
  }
  return d;
}

// Calcula la fecha límite de entrega al contador (25 días por defecto)
function getFechaEntregaContador(doc: DocumentoContable, cfg?: ConfigContabilidad | null): {
  fechaLimite: string;
  diasRestantes: number;
  esEntregado: boolean;
  estadoAlerta: "entregado" | "vencido" | "vence_hoy" | "proximo" | "al_dia";
} {
  const esEntregado = doc.estado === "Entregado al Contador";

  // Buscar si tiene fecha guardada en el concepto [ENTREGA_CONTADOR: YYYY-MM-DD]
  let fechaLimite = "";
  const match = (doc.concepto || "").match(/\[ENTREGA_CONTADOR:\s*([0-9-]+)\]/);
  if (cfg?.diaEntrega) {
    // día fijo de cada mes: la primera fecha de entrega desde que se emitió la factura
    fechaLimite = ymd(proximaEntrega(parseFechaDoc(doc.fecha) || new Date(), cfg.diaEntrega));
  } else if (match && match[1]) {
    fechaLimite = match[1];
  } else if (doc.fecha) {
    try {
      const parts = doc.fecha.includes("-") ? doc.fecha.split("-") : doc.fecha.split("/");
      let d: Date;
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        } else {
          d = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
        }
      } else {
        d = new Date(doc.fecha);
      }
      if (!isNaN(d.getTime())) {
        d.setDate(d.getDate() + 25);
        fechaLimite = d.toISOString().split("T")[0];
      }
    } catch {
      fechaLimite = "";
    }
  }

  if (!fechaLimite) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + 25);
    fechaLimite = fallback.toISOString().split("T")[0];
  }

  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);

  const limiteDate = new Date(fechaLimite + "T00:00:00");
  const diffTime = limiteDate.getTime() - hoy.getTime();
  const diasRestantes = Math.round(diffTime / (1000 * 60 * 60 * 24));

  let estadoAlerta: "entregado" | "vencido" | "vence_hoy" | "proximo" | "al_dia" = "al_dia";
  if (esEntregado) {
    estadoAlerta = "entregado";
  } else if (diasRestantes < 0) {
    estadoAlerta = "vencido";
  } else if (diasRestantes === 0) {
    estadoAlerta = "vence_hoy";
  } else if (diasRestantes <= Math.max(cfg?.diasAviso ?? 5, 1)) {
    estadoAlerta = "proximo";
  } else {
    estadoAlerta = "al_dia";
  }

  return { fechaLimite, diasRestantes, esEntregado, estadoAlerta };
}

// Limpia el concepto removiendo las etiquetas internas (N° de comprobante, moneda, IGV, entrega)
function cleanConcepto(concepto?: string): string {
  if (!concepto) return "Sin concepto";
  return leerFactura(concepto).texto || "Gasto o compra facturada";
}

// Reduce fotos grandes del celular antes de subirlas (Vercel no acepta más de ~4.5 MB por envío)
async function prepararArchivo(file: File): Promise<File> {
  const isImage = /^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) || /\.(jpe?g|png|webp)$/i.test(file.name);
  if (!isImage) {
    if (file.size > 4 * 1024 * 1024) {
      throw new Error("El PDF pesa más de 4 MB. Vuelve a exportarlo más liviano o sube una foto de la factura.");
    }
    return file;
  }
  if (file.size < 1.5 * 1024 * 1024) return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const max = 2200; // suficiente para leer letras pequeñas de la factura
  const k = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * k);
  canvas.height = Math.round(bitmap.height * k);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.86));
  if (!blob) return file;
  return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
}

export default function DocumentosContables() {
  const [docs, setDocs] = useState<DocumentoContable[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState<string>("todos");
  const [onlyPendingAlerts, setOnlyPendingAlerts] = useState<boolean>(false);

  // Notificaciones Web / Celular
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>("default");
  // Día de entrega al contador (todos los X de cada mes)
  const [cfg, setCfg] = useState<ConfigContabilidad>({ diaEntrega: null, diasAviso: 3 });
  const [cfgBorrador, setCfgBorrador] = useState<ConfigContabilidad>({ diaEntrega: null, diasAviso: 3 });
  const [showCalendario, setShowCalendario] = useState(false);
  const [guardandoCfg, setGuardandoCfg] = useState(false);
  // Edición de un comprobante ya guardado
  const [editingId, setEditingId] = useState<string | null>(null);
  const [descargandoId, setDescargandoId] = useState<string | null>(null);
  const [detalleAbierto, setDetalleAbierto] = useState<string | null>(null);

  // Modal IA Estados
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadingAi, setUploadingAi] = useState(false);
  const [aiStepText, setAiStepText] = useState("");
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiAvisos, setAiAvisos] = useState<string[]>([]);

  // Formulario de revisión / guardado
  const [formData, setFormData] = useState<{
    tipoDocumento: string;
    numeroDocumento?: string;
    emisor: string;
    ruc: string;
    fecha: string;
    fechaAlerta: string;
    monto: string;
    concepto: string;
    urlArchivo: string;
    estado: string;
    moneda?: string;
    subtotal?: number | null;
    igv?: number | null;
  }>({
    tipoDocumento: "Factura",
    numeroDocumento: "",
    emisor: "",
    ruc: "",
    fecha: new Date().toISOString().split("T")[0],
    fechaAlerta: "",
    monto: "",
    concepto: "",
    urlArchivo: "",
    estado: "Pendiente Contador",
  });
  const [isFormReady, setIsFormReady] = useState(false);
  const [savingDoc, setSavingDoc] = useState(false);

  // Modal Manual Estado
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);

  // Reemplazo de archivo para facturas de Telegram
  const [replacingDocId, setReplacingDocId] = useState<string | null>(null);
  const replaceFileInputRef = useRef<HTMLInputElement | null>(null);

  // Compartir documento directo a WhatsApp
  const [sharingDocId, setSharingDocId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setNotificationPermission(Notification.permission);
    }
  }, []);

  const loadDocs = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/documentos-contables");
      if (res.ok) {
        const data = await res.json();
        setDocs(data || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDocs();
  }, []);

  // Cargar el día de entrega guardado (base de datos; respaldo en este equipo)
  useEffect(() => {
    let vivo = true;
    const local = (() => { try { return JSON.parse(localStorage.getItem(CONFIG_LOCAL) || "null"); } catch { return null; } })();
    Promise.resolve().then(() => { if (vivo && local) { setCfg(local); setCfgBorrador(local); } });
    fetch("/api/config-contabilidad")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!vivo || !d) return;
        setCfg(d); setCfgBorrador(d);
        localStorage.setItem(CONFIG_LOCAL, JSON.stringify(d));
      })
      .catch(() => {});
    return () => { vivo = false; };
  }, []);

  const guardarCfg = async (nuevo: ConfigContabilidad) => {
    setGuardandoCfg(true);
    try {
      const r = await fetch("/api/config-contabilidad", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nuevo),
      });
      if (!r.ok) throw new Error();
      const d = await r.json();
      setCfg(d); setCfgBorrador(d);
      localStorage.setItem(CONFIG_LOCAL, JSON.stringify(d));
      localStorage.removeItem("tp-alerta-contador-dia");
      setShowCalendario(false);
    } catch {
      alert("No se pudo guardar el día de entrega. Revisa tu conexión e inténtalo de nuevo.");
    } finally {
      setGuardandoCfg(false);
    }
  };

  // Muestra una notificación (en Android hace falta el service worker; en PC sirve la directa)
  const mostrarNotificacion = async (titulo: string, cuerpo: string) => {
    const opciones: NotificationOptions = { body: cuerpo, icon: "/icon-192.png", badge: "/icon-192.png", tag: "alerta-contador", data: { url: "/sistema" } };
    try {
      if ("serviceWorker" in navigator) {
        const reg = (await navigator.serviceWorker.getRegistration("/")) || (await navigator.serviceWorker.register("/sw-alertas.js"));
        await navigator.serviceWorker.ready;
        await reg.showNotification(titulo, opciones);
        return;
      }
    } catch (e) {
      console.warn("Notificación con service worker no disponible:", e);
    }
    try { new Notification(titulo, opciones); } catch (e) { console.warn("No se pudo mostrar la notificación:", e); }
  };

  const textoProximaEntrega = (c: ConfigContabilidad) => {
    if (!c.diaEntrega) return "";
    const f = proximaEntrega(new Date(), c.diaEntrega);
    const t = f.toLocaleDateString("es-PE", { weekday: "long", day: "numeric", month: "long" });
    return t.charAt(0).toUpperCase() + t.slice(1);
  };

  // Campanita: activa las alertas en este celular o computadora
  const requestNotificationAccess = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      alert("Este navegador no permite alertas. En iPhone: abre la web en Safari, toca Compartir → \"Agregar a inicio\" y activa la campanita desde la app instalada.");
      return;
    }
    if (Notification.permission === "denied") {
      alert("Las alertas están bloqueadas en este navegador. Actívalas en la configuración del sitio (candado junto a la dirección → Notificaciones → Permitir) y vuelve a tocar la campanita.");
      return;
    }
    try {
      const perm = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
      setNotificationPermission(perm);
      if (perm === "granted") {
        await mostrarNotificacion(
          "🔔 Alertas activadas",
          cfg.diaEntrega
            ? `Te avisaré ${cfg.diasAviso ? `${cfg.diasAviso} día(s) antes de` : "el día de"} cada entrega al contador (todos los ${cfg.diaEntrega} de cada mes).`
            : "Te avisaré de las facturas por entregar al contador. Elige el día de entrega con el botón del calendario."
        );
        confetti({ particleCount: 30, spread: 50 });
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Aviso automático (una vez al día) cuando se acerca el día de entrega y hay facturas pendientes
  useEffect(() => {
    if (notificationPermission !== "granted" || docs.length === 0) return;
    const pendientes = docs.filter((d) => d.estado !== "Entregado al Contador");
    if (!pendientes.length) return;
    const hoy = ymd(new Date());
    if (localStorage.getItem("tp-alerta-contador-dia") === hoy) return;
    let titulo = "", cuerpo = "";
    if (cfg.diaEntrega) {
      const f = proximaEntrega(new Date(), cfg.diaEntrega);
      const dias = Math.round((f.getTime() - new Date(new Date().toDateString()).getTime()) / 86400000);
      const vencidas = pendientes.filter((d) => getFechaEntregaContador(d, cfg).estadoAlerta === "vencido").length;
      if (dias > cfg.diasAviso && !vencidas) return;
      titulo = dias === 0 ? "📋 Hoy toca entregar facturas al contador" : vencidas && dias > cfg.diasAviso ? "⚠️ Facturas atrasadas para el contador" : `📋 Entrega al contador en ${dias} día(s)`;
      cuerpo = `Tienes ${pendientes.length} comprobante(s) pendiente(s)${vencidas ? `, ${vencidas} de una entrega pasada` : ""}.`;
    } else {
      const urgentes = pendientes.filter((d) => ["vencido", "vence_hoy", "proximo"].includes(getFechaEntregaContador(d, cfg).estadoAlerta));
      if (!urgentes.length) return;
      titulo = "⚠️ Facturas por entregar al contador";
      cuerpo = `Tienes ${urgentes.length} factura(s) por entregar pronto.`;
    }
    localStorage.setItem("tp-alerta-contador-dia", hoy);
    mostrarNotificacion(titulo, cuerpo);
  }, [docs, notificationPermission, cfg]);

  // Descargar el archivo del comprobante
  const descargarDocumento = async (doc: DocumentoContable) => {
    if (!doc.urlArchivo) return;
    setDescargandoId(doc.id);
    try {
      const res = await fetch(doc.urlArchivo);
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const tipo = blob.type || "";
      const ext = tipo.includes("pdf") ? ".pdf" : tipo.includes("png") ? ".png" : tipo.includes("webp") ? ".webp" : tipo.includes("jp") ? ".jpg" : (doc.urlArchivo.match(/\.(pdf|png|jpe?g|webp)(\?|$)/i)?.[0].replace("?", "") || ".pdf");
      const nro = leerFactura(doc.concepto).nro;
      const nombre = `${doc.tipoDocumento || "Comprobante"}_${nro || ""}_${(doc.emisor || "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 30)}`.replace(/_+/g, "_") + ext;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = nombre;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch {
      window.open(doc.urlArchivo, "_blank", "noopener");
    } finally {
      setDescargandoId(null);
    }
  };

  // Abrir un comprobante guardado para corregir sus datos
  const abrirEdicion = (doc: DocumentoContable) => {
    const t = leerFactura(doc.concepto);
    const f = parseFechaDoc(doc.fecha);
    setFormData({
      tipoDocumento: doc.tipoDocumento || "Factura",
      numeroDocumento: t.nro || "",
      emisor: doc.emisor || "",
      ruc: doc.ruc || "",
      fecha: f ? ymd(f) : (doc.fecha || ""),
      fechaAlerta: t.entrega || "",
      monto: doc.monto != null ? String(doc.monto) : "",
      concepto: t.texto || "",
      urlArchivo: doc.urlArchivo || "",
      estado: doc.estado || "Pendiente Contador",
      moneda: t.moneda,
      subtotal: t.subtotal ?? null,
      igv: t.igv ?? null,
    });
    setEditingId(doc.id || null);
    setIsManualModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("¿Estás seguro que deseas eliminar este documento contable?")) return;
    try {
      const res = await fetch(`/api/documentos-contables?id=${id}`, { method: "DELETE" });
      if (res.ok) {
        setDocs((prev) => prev.filter((doc) => doc.id !== id));
      } else {
        alert("Hubo un error al eliminar el documento.");
      }
    } catch (e) {
      console.error(e);
      alert("Error de conexión al eliminar.");
    }
  };

  // Alternar estado de entrega al contador (Pendiente <-> Entregado)
  const toggleEntregadoContador = async (doc: DocumentoContable) => {
    const nuevoEstado = doc.estado === "Entregado al Contador" ? "Pendiente Contador" : "Entregado al Contador";
    try {
      const res = await fetch("/api/documentos-contables", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: doc.id, estado: nuevoEstado }),
      });

      if (res.ok) {
        setDocs((prev) =>
          prev.map((d) => (d.id === doc.id ? { ...d, estado: nuevoEstado } : d))
        );
        if (nuevoEstado === "Entregado al Contador") {
          confetti({ particleCount: 35, spread: 50 });
        }
      } else {
        alert("No se pudo actualizar el estado de entrega.");
      }
    } catch (e) {
      console.error(e);
      alert("Error de conexión al actualizar.");
    }
  };

  // Procesamiento del archivo con IA (Visión / OCR / SUNAT)
  const handleProcessFile = async (file: File) => {
    setUploadingAi(true);
    setAiError(null);
    setIsFormReady(false);

    try {
      setAiStepText("Subiendo comprobante a Supabase Storage...");

      const listo = await prepararArchivo(file);
      const bodyData = new FormData();
      bodyData.append("file", listo);
      bodyData.append("autoSave", "false");

      setTimeout(() => {
        setAiStepText("Leyendo RUC, emisor, productos y montos con OpenAI Visión...");
      }, 1000);

      const res = await fetch("/api/documentos-contables/procesar", {
        method: "POST",
        body: bodyData,
      });

      if (res.status === 413) {
        throw new Error("El archivo es demasiado pesado para subirlo. Prueba con una foto o un PDF más liviano.");
      }
      const result = await res.json().catch(() => ({ error: "Respuesta inválida del servidor." }));

      if (!res.ok || !result.ok) {
        throw new Error(result.error || "No se pudo extraer la información del comprobante.");
      }

      const { datos, urlArchivo } = result;

      // Calcular plazo por defecto de 25 días desde la fecha de la factura
      let fechaAlertaCalc = datos.fechaAlerta || "";
      if (!fechaAlertaCalc && datos.fecha) {
        try {
          const d = new Date(datos.fecha);
          if (!isNaN(d.getTime())) {
            d.setDate(d.getDate() + 25);
            fechaAlertaCalc = d.toISOString().split("T")[0];
          }
        } catch {
          fechaAlertaCalc = "";
        }
      }

      setFormData({
        tipoDocumento: datos.tipoDocumento || "Factura",
        numeroDocumento: datos.numeroDocumento || "",
        emisor: datos.emisor || "",
        ruc: datos.ruc || "",
        fecha: datos.fecha || new Date().toISOString().split("T")[0],
        fechaAlerta: fechaAlertaCalc,
        monto: datos.monto ? String(datos.monto) : "",
        concepto: datos.concepto || "",
        urlArchivo: urlArchivo || "",
        estado: "Pendiente Contador",
        moneda: datos.moneda || "PEN",
        subtotal: datos.subtotal ?? null,
        igv: datos.igv ?? null,
      });
      const avisosIA: string[] = Array.isArray(datos.avisos) ? datos.avisos : [];

      // Guardar automáticamente la factura con su archivo (luego se puede corregir y guardar cambios)
      const nroIA = String(datos.numeroDocumento || "").toUpperCase().replace(/\s+/g, "");
      const rucIA = String(datos.ruc || "").replace(/\D/g, "");
      const repetida = nroIA && rucIA && docs.find((d) => (d.ruc || "") === rucIA && (leerFactura(d.concepto).nro || "") === nroIA);
      if (repetida) {
        avisosIA.unshift(`Este comprobante (${nroIA}) ya estaba registrado: no se guardó otra vez. Si quieres duplicarlo, pulsa Guardar.`);
      } else if (datos.emisor && Number(datos.monto) > 0) {
        try {
          const payloadIA: DocumentoContable = {
            id: `DOC-CONT-${Date.now()}`,
            tipoDocumento: datos.tipoDocumento || "Factura",
            fecha: datos.fecha || ymd(new Date()),
            monto: Number(datos.monto) || 0,
            emisor: String(datos.emisor).trim(),
            ruc: rucIA,
            concepto: armarConcepto(datos.concepto || "", {
              nro: nroIA || undefined, moneda: datos.moneda, subtotal: datos.subtotal ?? undefined, igv: datos.igv ?? undefined,
              entrega: fechaAlertaCalc || undefined,
            }),
            urlArchivo: urlArchivo || "",
            estado: "Pendiente Contador",
          };
          const rs = await fetch("/api/documentos-contables", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payloadIA) });
          if (rs.ok) {
            const guardado = await rs.json();
            setDocs((prev) => [guardado, ...prev]);
            setEditingId(guardado.id || payloadIA.id);
            avisosIA.unshift("✓ Factura guardada automáticamente con su archivo. Revisa los datos: si algo salió mal, corrígelo y pulsa “Guardar cambios”.");
          } else {
            avisosIA.unshift("No se pudo guardar automáticamente: revisa los datos y pulsa Guardar.");
          }
        } catch {
          avisosIA.unshift("No se pudo guardar automáticamente: revisa los datos y pulsa Guardar.");
        }
      } else {
        avisosIA.unshift("Faltan datos (emisor o monto): complétalos y pulsa Guardar.");
      }
      setAiAvisos(avisosIA);

      setIsFormReady(true);
      confetti({ particleCount: 40, spread: 60, origin: { y: 0.6 } });
    } catch (err: any) {
      console.error("Error al procesar archivo:", err);
      setAiError(err.message || "Error al procesar la factura con la IA.");
    } finally {
      setUploadingAi(false);
      setAiStepText("");
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleProcessFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleProcessFile(file);
    }
  };

  // Guardar documento verificado en la base de datos
  const handleSaveDocument = async () => {
    if (!formData.emisor.trim() || !formData.monto) {
      alert("Por favor completa al menos el Emisor y el Monto.");
      return;
    }

    const nro = (formData.numeroDocumento || "").toUpperCase().replace(/\s+/g, "");
    const ruc = formData.ruc.replace(/\D/g, "");
    if (nro && ruc) {
      const repetido = docs.find((d) => d.id !== editingId && (d.ruc || "") === ruc && (leerFactura(d.concepto).nro || "") === nro);
      if (repetido && !confirm(`Este comprobante (${nro} de RUC ${ruc}) ya está registrado. ¿Guardarlo de todas formas?`)) return;
    }

    setSavingDoc(true);
    try {
      const conceptoConAlerta = armarConcepto(formData.concepto, {
        nro: nro || undefined,
        moneda: formData.moneda,
        subtotal: formData.subtotal ?? undefined,
        igv: formData.igv ?? undefined,
        entrega: formData.fechaAlerta || undefined,
      });

      const payload: DocumentoContable = {
        id: `DOC-CONT-${Date.now()}`,
        tipoDocumento: formData.tipoDocumento,
        fecha: formData.fecha,
        monto: parseFloat(formData.monto) || 0,
        emisor: formData.emisor.trim(),
        ruc,
        concepto: conceptoConAlerta,
        urlArchivo: formData.urlArchivo,
        estado: formData.estado || "Pendiente Contador",
      };

      if (editingId) {
        // corregir un comprobante ya guardado (se conserva su archivo y su código)
        const { id: _nuevoId, ...cambios } = payload;
        const resE = await fetch("/api/documentos-contables", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: editingId, ...cambios }),
        });
        if (!resE.ok) {
          const err = await resE.json().catch(() => ({}));
          alert(err.error || "No se pudieron guardar los cambios.");
          return;
        }
        const actualizado = await resE.json();
        setDocs((prev) => prev.map((d) => (d.id === editingId ? { ...d, ...actualizado } : d)));
        setIsManualModalOpen(false);
        setIsAiModalOpen(false);
        setIsFormReady(false);
        setEditingId(null);
        return;
      }

      const res = await fetch("/api/documentos-contables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const saved = await res.json();
        setDocs((prev) => [saved, ...prev]);
        setIsAiModalOpen(false);
        setIsManualModalOpen(false);
        setIsFormReady(false);
        confetti({ particleCount: 60, spread: 70, origin: { y: 0.4 } });
      } else {
        const err = await res.json();
        alert(err.error || "Error al guardar el documento contable.");
      }
    } catch (e) {
      console.error("Error guardando:", e);
      alert("Error de conexión al guardar.");
    } finally {
      setSavingDoc(false);
    }
  };

  // Reemplazar archivo de Telegram expirado con un archivo nuevo permanente
  const handleReplaceFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !replacingDocId) return;

    try {
      const uploadData = new FormData();
      uploadData.append("file", file);
      uploadData.append("subfolder", "facturas");

      const upRes = await fetch("/api/upload", {
        method: "POST",
        body: uploadData,
      });

      const upJson = await upRes.json();
      if (!upRes.ok || !upJson.url) {
        alert("No se pudo subir el archivo.");
        return;
      }

      const patchRes = await fetch("/api/documentos-contables", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: replacingDocId, urlArchivo: upJson.url }),
      });

      if (patchRes.ok) {
        archivosCache.current.delete(replacingDocId);
        setDocs((prev) =>
          prev.map((d) => (d.id === replacingDocId ? { ...d, urlArchivo: upJson.url } : d))
        );
        alert("✅ Archivo adjuntado y guardado permanentemente en Supabase.");
        confetti({ particleCount: 30, spread: 50 });
      }
    } catch (err) {
      console.error(err);
      alert("Error al adjuntar el archivo.");
    } finally {
      setReplacingDocId(null);
    }
  };

  // Compartir el ARCHIVO de la factura (PDF o imagen) por WhatsApp u otra app.
  // El celular solo permite compartir justo después de un toque: si el archivo tarda en
  // bajar, se muestra un botón "Compartir archivo" para tocarlo cuando ya está listo.
  const archivosCache = useRef<Map<string, File>>(new Map());
  const [archivoListo, setArchivoListo] = useState<{ doc: DocumentoContable; file: File } | null>(null);

  const obtenerArchivo = async (doc: DocumentoContable): Promise<File> => {
    const cache = archivosCache.current.get(doc.id);
    if (cache) return cache;
    const res = await fetch(doc.urlArchivo!);
    if (!res.ok) throw new Error("No se pudo obtener el archivo");
    const blob = await res.blob();
    const urlLower = (doc.urlArchivo || "").toLowerCase();
    let mime = blob.type || "";
    let ext = ".pdf";
    if (mime.includes("jp") || /\.jpe?g(\?|$)/.test(urlLower)) { ext = ".jpg"; mime = "image/jpeg"; }
    else if (mime.includes("png") || /\.png(\?|$)/.test(urlLower)) { ext = ".png"; mime = "image/png"; }
    else if (mime.includes("webp") || /\.webp(\?|$)/.test(urlLower)) { ext = ".webp"; mime = "image/webp"; }
    else { ext = ".pdf"; mime = "application/pdf"; }
    const nro = leerFactura(doc.concepto).nro;
    const base = `${doc.tipoDocumento || "Comprobante"}_${nro || ""}_${(doc.emisor || "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 30)}`.replace(/_+/g, "_").replace(/_$/, "");
    const file = new File([blob], base + ext, { type: mime });
    archivosCache.current.set(doc.id, file);
    return file;
  };

  // Empieza a bajar el archivo apenas el dedo o el mouse se acerca al botón
  const precargarArchivo = (doc: DocumentoContable) => {
    if (doc.urlArchivo && !doc.urlArchivo.includes("api.telegram.org") && !archivosCache.current.has(doc.id)) {
      obtenerArchivo(doc).catch(() => {});
    }
  };

  const puedeCompartirArchivos = (file: File) =>
    typeof navigator !== "undefined" && typeof navigator.share === "function" && !!(navigator as any).canShare && (navigator as any).canShare({ files: [file] });

  const compartirArchivo = async (file: File) => {
    // solo el archivo: si se agrega texto, WhatsApp en iPhone envía el texto y omite el archivo
    await navigator.share({ files: [file] });
  };

  const compartirDocumentoWhatsApp = async (doc: DocumentoContable) => {
    if (!doc.urlArchivo || doc.urlArchivo.includes("api.telegram.org")) {
      alert("Este comprobante no tiene su archivo guardado. Usa “Adjuntar archivo” para subir el PDF o la foto y luego podrás compartirlo.");
      return;
    }
    setSharingDocId(doc.id);
    let file: File;
    try {
      file = await obtenerArchivo(doc);
    } catch {
      setSharingDocId(null);
      alert("No se pudo descargar el archivo de la factura. Revisa tu conexión e inténtalo de nuevo.");
      return;
    }
    setSharingDocId(null);
    if (!puedeCompartirArchivos(file)) {
      setArchivoListo({ doc, file }); // computadora sin "compartir": se ofrece descargarlo
      return;
    }
    try {
      await compartirArchivo(file);
    } catch (err: any) {
      if (err?.name === "AbortError") return; // canceló
      setArchivoListo({ doc, file }); // el permiso del toque venció: pedir un toque más
    }
  };

  // Filtrado y estadísticas
  const filtered = useMemo(() => {
    return docs.filter((d) => {
      const matchesSearch =
        (d.emisor || "").toLowerCase().includes(search.toLowerCase()) ||
        (d.ruc || "").includes(search) ||
        (d.concepto || "").toLowerCase().includes(search.toLowerCase()) ||
        (d.tipoDocumento || "").toLowerCase().includes(search.toLowerCase());

      if (!matchesSearch) return false;

      if (filterType !== "todos") {
        if (!(d.tipoDocumento || "").toLowerCase().includes(filterType.toLowerCase())) {
          return false;
        }
      }

      if (onlyPendingAlerts) {
        const info = getFechaEntregaContador(d, cfg);
        if (info.esEntregado) return false;
      }

      return true;
    });
  }, [docs, search, filterType, onlyPendingAlerts, cfg]);

  const totalMonto = useMemo(() => {
    return docs.reduce((acc, curr) => acc + (Number(curr.monto) || 0), 0);
  }, [docs]);

  // Contadores de alertas
  const alertasResumen = useMemo(() => {
    let pendientes = 0;
    let urgentes = 0;
    let entregados = 0;

    docs.forEach((d) => {
      const info = getFechaEntregaContador(d, cfg);
      if (info.esEntregado) {
        entregados++;
      } else {
        pendientes++;
        if (info.estadoAlerta === "vencido" || info.estadoAlerta === "vence_hoy" || info.estadoAlerta === "proximo") {
          urgentes++;
        }
      }
    });

    return { pendientes, urgentes, entregados };
  }, [docs, cfg]);

  return (
    <div className="w-full max-w-7xl mx-auto px-2 sm:px-4 py-4 sm:py-8 space-y-6 animate-in fade-in duration-300">
      {/* Input oculto para reemplazar archivo de Telegram */}
      <input
        ref={replaceFileInputRef}
        type="file"
        accept="image/*,.pdf,application/pdf"
        className="hidden"
        onChange={handleReplaceFile}
      />

      {/* Barra de Estadísticas / KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="p-4 sm:p-5 rounded-3xl bg-slate-900/80 border border-slate-800 backdrop-blur-xl shadow-lg flex items-center gap-4">
          <div className="p-3 rounded-2xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
            <Receipt className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Comprobantes</div>
            <div className="text-xl sm:text-2xl font-black text-white">{docs.length} registrados</div>
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-3xl bg-slate-900/80 border border-slate-800 backdrop-blur-xl shadow-lg flex items-center gap-4">
          <div className="p-3 rounded-2xl bg-sky-500/10 text-sky-400 border border-sky-500/20 shrink-0">
            <TrendingUp className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Monto Total Invertido</div>
            <div className="text-xl sm:text-2xl font-black text-emerald-400">
              S/ {totalMonto.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-3xl bg-slate-900/80 border border-slate-800 backdrop-blur-xl shadow-lg flex items-center gap-4">
          <div className="p-3 rounded-2xl bg-purple-500/10 text-purple-400 border border-purple-500/20 shrink-0">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Lector Inteligente</div>
            <div className="text-xs sm:text-sm font-semibold text-slate-300">
              OpenAI Visión + Extractor Zlib Activo
            </div>
          </div>
        </div>
      </div>

      {/* Cabecera Principal con Acciones y Búsqueda */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl">
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5">
            <Receipt className="w-6 h-6 text-emerald-400" />
            Contabilidad y Facturas
          </h2>
          <p className="text-slate-400 text-xs sm:text-sm">
            Carga fotos o PDFs. La IA extraerá automáticamente RUC, proveedor, montos y productos comprados.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Campanita: activar alertas en este celular o computadora */}
          <button
            type="button"
            onClick={requestNotificationAccess}
            className={`relative flex size-11 shrink-0 items-center justify-center rounded-2xl border transition-colors ${
              notificationPermission === "granted"
                ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                : "bg-white/[0.06] text-slate-300 border-white/10 hover:bg-white/[0.12] hover:text-white"
            }`}
            title={notificationPermission === "granted" ? "Alertas activas en este equipo (toca para probar)" : "Activar alertas en este celular o computadora"}
            aria-label={notificationPermission === "granted" ? "Alertas activas" : "Activar alertas"}
          >
            <Bell className="w-5 h-5" />
            <span className={`absolute right-2 top-2 size-2 rounded-full ${notificationPermission === "granted" ? "bg-emerald-400" : alertasResumen.urgentes ? "bg-amber-400 animate-pulse" : "bg-slate-600"}`} />
          </button>

          {/* Calendario: día de entrega al contador */}
          <button
            type="button"
            onClick={() => { setCfgBorrador(cfg); setShowCalendario(true); }}
            className="flex h-11 shrink-0 items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.06] px-3 text-slate-300 transition-colors hover:bg-white/[0.12] hover:text-white"
            title="Día de entrega de facturas al contador"
            aria-label="Elegir el día de entrega al contador"
          >
            <CalendarDays className="w-5 h-5" />
            <span className="text-xs font-bold">{cfg.diaEntrega ? `Día ${cfg.diaEntrega}` : "Entrega"}</span>
          </button>

          {/* Botón Principal: Subir con IA */}
          <button
            onClick={() => {
              setIsFormReady(false);
              setAiError(null);
              setAiAvisos([]);
              setEditingId(null);
              setIsAiModalOpen(true);
            }}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 hover:from-emerald-400 hover:to-teal-500 active:scale-95 text-white font-bold text-xs sm:text-sm px-4 sm:px-5 py-2.5 rounded-2xl shadow-lg shadow-emerald-500/25 transition-all"
          >
            <Sparkles className="w-4 h-4 text-emerald-200" />
            <span>Subir Factura (PDF / Foto) con IA</span>
          </button>

          {/* Botón Secundario: Registro Manual */}
          <button
            onClick={() => {
              const hoy = new Date();
              const alerta = new Date();
              alerta.setDate(alerta.getDate() + 25);
              setFormData({
                tipoDocumento: "Factura",
                numeroDocumento: "",
                emisor: "",
                ruc: "",
                fecha: hoy.toISOString().split("T")[0],
                fechaAlerta: alerta.toISOString().split("T")[0],
                monto: "",
                concepto: "",
                urlArchivo: "",
                estado: "Pendiente Contador",
              });
              setEditingId(null);
              setIsManualModalOpen(true);
            }}
            className="flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] active:bg-white/[0.18] text-slate-300 hover:text-white border border-white/10 text-xs sm:text-sm font-semibold transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Manual</span>
          </button>
        </div>
      </div>

      {/* Filtros rápidos y Barra de Búsqueda */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Pestañas de Filtro */}
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "todos", label: "Todos" },
            { id: "factura", label: "Facturas" },
            { id: "boleta", label: "Boletas" },
            { id: "recibo", label: "Recibos" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilterType(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 ${
                filterType === tab.id
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                  : "bg-slate-900/60 text-slate-400 hover:text-white border border-slate-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
          <button
            onClick={() => setOnlyPendingAlerts(!onlyPendingAlerts)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 border ${
              onlyPendingAlerts ? "bg-amber-500/20 text-amber-200 border-amber-500/40" : "bg-slate-900/60 text-slate-400 hover:text-white border-slate-800"
            }`}
          >
            Pendientes · {alertasResumen.pendientes}
          </button>
        </div>

        {/* Input de Búsqueda */}
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por emisor, RUC o producto..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 pr-4 py-2 w-full rounded-xl bg-slate-900/90 border border-slate-800 text-xs sm:text-sm text-white focus:border-emerald-500 focus:outline-none transition-colors"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Vista de Tarjetas para Móviles (iOS / Teléfonos) */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:hidden">
        {loading ? (
          <div className="p-8 text-center text-slate-500 bg-slate-900/50 rounded-3xl border border-slate-800">
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-400" />
            Cargando documentos...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-slate-500 bg-slate-900/50 rounded-3xl border border-slate-800">
            <FileText className="w-8 h-8 mx-auto mb-2 text-slate-600" />
            No se encontraron documentos contables.
          </div>
        ) : (
          filtered.map((doc) => {
            const alerta = getFechaEntregaContador(doc, cfg);
            const isTelegramUrl = (doc.urlArchivo || "").includes("api.telegram.org");

            return (
              <div
                key={doc.id}
                className="p-4 rounded-2xl bg-slate-900 border border-slate-800/80 shadow-md space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      {doc.tipoDocumento}{leerFactura(doc.concepto).nro ? ` · ${leerFactura(doc.concepto).nro}` : ""}
                    </span>
                    {/* Badge de Alerta de Entrega */}
                    {alerta.esEntregado ? (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                        <Check className="w-3 h-3" /> Entregado
                      </span>
                    ) : alerta.estadoAlerta === "vencido" ? (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 animate-pulse flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> Vencido ({Math.abs(alerta.diasRestantes)}d)
                      </span>
                    ) : alerta.estadoAlerta === "vence_hoy" ? (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 font-black">
                        ¡Vence HOY!
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/25">
                        Plazo: {alerta.diasRestantes}d
                      </span>
                    )}
                  </div>

                  <span className="shrink-0 text-base font-black text-emerald-400">
                    {simboloMoneda(leerFactura(doc.concepto).moneda)} {Number(doc.monto).toFixed(2)}
                  </span>
                </div>

                <div>
                  <div className="font-bold text-white text-sm break-words">{doc.emisor}</div>
                  <div className="text-xs text-slate-400 font-mono mt-0.5">
                    RUC: {doc.ruc || "N/A"} {doc.fecha ? `• Emitido: ${doc.fecha}` : ""}
                  </div>
                </div>

                {/* Detalle de Productos / Compra */}
                <div className="text-xs text-slate-300 bg-slate-950/60 p-2.5 rounded-xl border border-slate-800/60 space-y-1">
                  <div className="text-[10px] uppercase font-bold text-slate-400">Detalle / Productos:</div>
                  <div className="leading-relaxed break-words whitespace-pre-wrap">{cleanConcepto(doc.concepto)}</div>
                </div>

                {/* Botones de Acción Móvil */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/60">
                  <div className="flex items-center gap-2">
                    {/* Botón Ver Comprobante */}
                    {doc.urlArchivo && !isTelegramUrl ? (
                      <a
                        href={doc.urlArchivo}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 py-1.5 rounded-xl border border-emerald-500/20"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Ver Factura
                      </a>
                    ) : (
                      <button
                        onClick={() => {
                          setReplacingDocId(doc.id);
                          replaceFileInputRef.current?.click();
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 px-2 py-1.5 rounded-xl border border-amber-500/20"
                        title="El enlace temporal de Telegram expiró. Presiona para adjuntar el archivo directamente a Supabase."
                      >
                        <UploadCloud className="w-3.5 h-3.5" />
                        Adjuntar Archivo
                      </button>
                    )}

                    {/* Compartir el archivo (WhatsApp u otra app) */}
                    <button
                      onClick={() => compartirDocumentoWhatsApp(doc)}
                      onTouchStart={() => precargarArchivo(doc)}
                      onMouseEnter={() => precargarArchivo(doc)}
                      disabled={sharingDocId === doc.id}
                      className="flex size-9 items-center justify-center text-emerald-400 hover:text-emerald-300 bg-emerald-500/10 rounded-xl border border-emerald-500/20 disabled:opacity-50 transition-all"
                      title="Compartir el archivo (WhatsApp, correo…)"
                      aria-label="Compartir archivo"
                    >
                      {sharingDocId === doc.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {/* Editar y descargar */}
                    <button
                      onClick={() => abrirEdicion(doc)}
                      className="flex size-9 items-center justify-center text-sky-300 bg-sky-500/10 hover:bg-sky-500/20 rounded-xl border border-sky-500/20"
                      title="Editar datos"
                      aria-label="Editar"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {doc.urlArchivo && !isTelegramUrl && (
                      <button
                        onClick={() => descargarDocumento(doc)}
                        disabled={descargandoId === doc.id}
                        className="flex size-9 items-center justify-center text-slate-300 bg-slate-800/60 hover:bg-slate-700 rounded-xl disabled:opacity-50"
                        title="Descargar archivo"
                        aria-label="Descargar"
                      >
                        {descargandoId === doc.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                      </button>
                    )}
                    {/* Botón Marcar Entregado */}
                    <button
                      onClick={() => toggleEntregadoContador(doc)}
                      className={`text-[11px] font-bold px-2.5 py-1.5 rounded-xl border transition-all ${
                        alerta.esEntregado
                          ? "bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700"
                          : "bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border-emerald-500/40"
                      }`}
                    >
                      {alerta.esEntregado ? "Desmarcar" : "Marcar Entregado"}
                    </button>

                    {/* Botón Eliminar */}
                    <button
                      onClick={() => doc.id && handleDelete(doc.id)}
                      className="flex size-9 items-center justify-center text-slate-400 hover:text-rose-400 bg-slate-800/60 rounded-xl"
                      title="Eliminar"
                      aria-label="Eliminar"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Vista de Tabla para Escritorio (pantallas grandes) */}
      <div className="hidden xl:block bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full table-fixed text-left text-sm text-slate-300">
            <colgroup>
              <col className="w-[150px]" />
              <col className="w-[190px]" />
              <col />
              <col className="w-[120px]" />
              <col className="w-[130px]" />
              <col className="w-[232px]" />
            </colgroup>
            <thead className="text-[11px] text-slate-400 uppercase bg-slate-950/70 border-b border-slate-800">
              <tr>
                <th className="px-4 py-3.5 font-bold">Comprobante</th>
                <th className="px-4 py-3.5 font-bold">Emisor / RUC</th>
                <th className="px-4 py-3.5 font-bold">Detalle</th>
                <th className="px-4 py-3.5 font-bold text-right">Monto</th>
                <th className="px-4 py-3.5 font-bold">Entrega</th>
                <th className="px-4 py-3.5 font-bold text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-slate-500">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-400" />
                    Cargando documentos contables...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-slate-500">
                    <FileText className="w-8 h-8 mx-auto mb-2 text-slate-600" />
                    No se encontraron documentos contables.
                  </td>
                </tr>
              ) : (
                filtered.map((doc) => {
                  const alerta = getFechaEntregaContador(doc, cfg);
                  const isTelegramUrl = (doc.urlArchivo || "").includes("api.telegram.org");
                  const tieneArchivo = !!doc.urlArchivo && !isTelegramUrl;
                  const nro = leerFactura(doc.concepto).nro;
                  const abierto = detalleAbierto === doc.id;
                  const btn = "flex size-9 items-center justify-center rounded-xl transition-colors disabled:opacity-50";

                  return (
                    <tr key={doc.id} className="align-top hover:bg-slate-800/40 transition-colors">
                      <td className="px-4 py-3.5">
                        <span className="inline-block max-w-full truncate px-2 py-0.5 rounded-md text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" title={`${doc.tipoDocumento}${nro ? ` · ${nro}` : ""}`}>
                          {doc.tipoDocumento}
                        </span>
                        {nro && <div className="mt-1 truncate font-mono text-xs text-slate-200" title={nro}>{nro}</div>}
                        <div className="mt-0.5 text-xs text-slate-400">{doc.fecha || "Sin fecha"}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-slate-200 break-words leading-snug">{doc.emisor}</div>
                        <div className="text-xs text-slate-400 font-mono">RUC: {doc.ruc || "N/A"}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => setDetalleAbierto(abierto ? null : doc.id)}
                          className="group w-full text-left"
                          title={abierto ? "Ver menos" : "Ver detalle completo"}
                        >
                          <span className={`block text-xs text-slate-300 break-words whitespace-pre-wrap ${abierto ? "" : "line-clamp-3"}`}>
                            {cleanConcepto(doc.concepto)}
                          </span>
                          <span className="mt-1 inline-flex items-center gap-0.5 text-[11px] font-semibold text-slate-500 group-hover:text-slate-300">
                            {abierto ? "Ver menos" : "Ver todo"} <ChevronDown className={`w-3 h-3 transition-transform ${abierto ? "rotate-180" : ""}`} />
                          </span>
                        </button>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <span className="font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                          {simboloMoneda(leerFactura(doc.concepto).moneda)} {Number(doc.monto).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        {alerta.esEntregado ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-300 bg-emerald-500/15 px-2 py-1 rounded-lg border border-emerald-500/30">
                            <Check className="w-3.5 h-3.5" /> Entregado
                          </span>
                        ) : alerta.estadoAlerta === "vencido" ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-300 bg-rose-500/20 px-2 py-1 rounded-lg border border-rose-500/30">
                            <AlertTriangle className="w-3.5 h-3.5" /> Vencido
                          </span>
                        ) : alerta.estadoAlerta === "vence_hoy" ? (
                          <span className="inline-flex text-xs font-black text-rose-200 bg-rose-500/30 px-2 py-1 rounded-lg border border-rose-500/40">¡Hoy!</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 bg-amber-500/15 px-2 py-1 rounded-lg border border-amber-500/25">
                            <Clock className="w-3 h-3" /> {alerta.diasRestantes} días
                          </span>
                        )}
                        <div className="mt-1 text-[11px] text-slate-500">{alerta.fechaLimite}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          {tieneArchivo ? (
                            <a href={doc.urlArchivo} target="_blank" rel="noreferrer" className={`${btn} bg-slate-800/60 text-slate-300 hover:bg-slate-700 hover:text-white`} title="Ver archivo" aria-label="Ver archivo">
                              <Eye className="w-4 h-4" />
                            </a>
                          ) : (
                            <button
                              onClick={() => { setReplacingDocId(doc.id); replaceFileInputRef.current?.click(); }}
                              className={`${btn} bg-amber-500/10 text-amber-400 hover:bg-amber-500/20`}
                              title="Adjuntar el archivo (PDF o foto)"
                              aria-label="Adjuntar archivo"
                            >
                              <UploadCloud className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => compartirDocumentoWhatsApp(doc)}
                            onMouseEnter={() => precargarArchivo(doc)}
                            disabled={sharingDocId === doc.id}
                            className={`${btn} bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20`}
                            title="Compartir el archivo (WhatsApp, correo…)"
                            aria-label="Compartir archivo"
                          >
                            {sharingDocId === doc.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                          </button>
                          {tieneArchivo && (
                            <button
                              onClick={() => descargarDocumento(doc)}
                              disabled={descargandoId === doc.id}
                              className={`${btn} bg-slate-800/60 text-slate-300 hover:bg-slate-700 hover:text-white`}
                              title="Descargar archivo"
                              aria-label="Descargar archivo"
                            >
                              {descargandoId === doc.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                            </button>
                          )}
                          <button onClick={() => abrirEdicion(doc)} className={`${btn} bg-sky-500/10 text-sky-300 hover:bg-sky-500/20`} title="Editar datos" aria-label="Editar">
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => toggleEntregadoContador(doc)}
                            className={`${btn} ${alerta.esEntregado ? "bg-emerald-500/25 text-emerald-200" : "bg-slate-800/60 text-slate-400 hover:bg-emerald-500/20 hover:text-emerald-300"}`}
                            title={alerta.esEntregado ? "Entregado al contador (toca para desmarcar)" : "Marcar como entregado al contador"}
                            aria-label={alerta.esEntregado ? "Desmarcar entregado" : "Marcar entregado"}
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button onClick={() => doc.id && handleDelete(doc.id)} className={`${btn} bg-slate-800/50 text-slate-400 hover:bg-rose-500/20 hover:text-rose-400`} title="Eliminar" aria-label="Eliminar">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Calendario: día de cada mes para entregar las facturas al contador */}
      {showCalendario && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 p-3 backdrop-blur-sm sm:items-center" onClick={() => setShowCalendario(false)}>
          <div className="w-full max-w-sm rounded-3xl border border-slate-800 bg-slate-900 p-5 shadow-2xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Día de entrega al contador">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white">Entrega al contador</h3>
                <p className="text-xs text-slate-400">
                  {cfgBorrador.diaEntrega ? <>Todos los <b className="text-white">{cfgBorrador.diaEntrega}</b> de cada mes</> : "Elige el día de cada mes"}
                </p>
              </div>
              <button onClick={() => setShowCalendario(false)} className="rounded-xl p-2 text-slate-400 hover:bg-slate-800 hover:text-white" aria-label="Cerrar">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-7 gap-1.5">
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <button
                  key={d}
                  onClick={() => setCfgBorrador({ ...cfgBorrador, diaEntrega: d })}
                  className={`aspect-square rounded-xl text-sm font-semibold tabular-nums transition-colors ${
                    cfgBorrador.diaEntrega === d ? "bg-emerald-500 text-white" : "bg-slate-800/70 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
            {cfgBorrador.diaEntrega && cfgBorrador.diaEntrega > 28 && (
              <p className="mt-2 text-[11px] text-slate-500">En los meses más cortos se usará el último día del mes.</p>
            )}
            <label className="mt-4 block">
              <span className="mb-1 block text-xs font-bold text-slate-300">Avisarme</span>
              <select
                value={cfgBorrador.diasAviso}
                onChange={(e) => setCfgBorrador({ ...cfgBorrador, diasAviso: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              >
                <option value={0}>El mismo día</option>
                <option value={1}>1 día antes</option>
                <option value={2}>2 días antes</option>
                <option value={3}>3 días antes</option>
                <option value={5}>5 días antes</option>
                <option value={7}>Una semana antes</option>
              </select>
            </label>
            {cfgBorrador.diaEntrega && (
              <p className="mt-3 rounded-2xl bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                Próxima entrega: <b>{textoProximaEntrega(cfgBorrador)}</b>
              </p>
            )}
            <div className="mt-4 flex items-center justify-between gap-2">
              {cfg.diaEntrega ? (
                <button onClick={() => guardarCfg({ diaEntrega: null, diasAviso: cfgBorrador.diasAviso })} disabled={guardandoCfg} className="text-xs font-semibold text-slate-400 underline underline-offset-4 hover:text-white">
                  Quitar día fijo
                </button>
              ) : <span />}
              <button
                onClick={() => guardarCfg(cfgBorrador)}
                disabled={guardandoCfg || !cfgBorrador.diaEntrega}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-400 disabled:opacity-50"
              >
                {guardandoCfg ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />} Guardar
              </button>
            </div>
            {notificationPermission !== "granted" && (
              <p className="mt-3 text-[11px] text-slate-500">Toca la campanita para recibir el aviso en este celular o computadora.</p>
            )}
          </div>
        </div>
      )}

      {/* Archivo listo para compartir (cuando el celular pide un toque más) */}
      {archivoListo && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/80 p-3 backdrop-blur-sm sm:items-center" onClick={() => setArchivoListo(null)}>
          <div className="w-full max-w-sm rounded-3xl border border-slate-800 bg-slate-900 p-5 shadow-2xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Compartir archivo">
            <h3 className="text-base font-bold text-white">Archivo listo</h3>
            <p className="mt-1 break-all text-xs text-slate-400">{archivoListo.file.name}</p>
            {puedeCompartirArchivos(archivoListo.file) ? (
              <button
                onClick={async () => {
                  try { await compartirArchivo(archivoListo.file); setArchivoListo(null); }
                  catch (e: any) { if (e?.name !== "AbortError") alert("No se pudo abrir el menú de compartir. Usa Descargar y envíalo desde WhatsApp."); }
                }}
                className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 text-sm font-bold text-white hover:bg-emerald-400"
              >
                <Send className="w-4 h-4" /> Compartir archivo (WhatsApp…)
              </button>
            ) : (
              <p className="mt-3 rounded-2xl bg-slate-800/70 p-3 text-xs text-slate-300">
                Este navegador no puede enviar archivos directo a WhatsApp. Descárgalo y en WhatsApp Web toca el clip 📎 para adjuntarlo.
              </p>
            )}
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button onClick={() => descargarDocumento(archivoListo.doc)} className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl bg-slate-800 text-sm font-semibold text-slate-200 hover:bg-slate-700">
                <Download className="w-4 h-4" /> Descargar
              </button>
              <a href="https://web.whatsapp.com/" target="_blank" rel="noreferrer" className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl bg-slate-800 text-sm font-semibold text-slate-200 hover:bg-slate-700">
                <ExternalLink className="w-4 h-4" /> WhatsApp Web
              </a>
            </div>
            <button onClick={() => setArchivoListo(null)} className="mt-3 w-full text-center text-xs font-semibold text-slate-500 hover:text-white">Cerrar</button>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL 1: SUBIR Y LEER FACTURA CON INTELIGENCIA ARTIFICIAL    */}
      {/* ============================================================ */}
      {isAiModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200">
          <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-800 bg-slate-950/60">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-white">
                    Escanear Factura con Inteligencia Artificial
                  </h3>
                  <p className="text-xs text-slate-400">
                    Extrae automáticamente RUC, emisor, productos y programa la entrega al contador (25 días).
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  if (!uploadingAi) setIsAiModalOpen(false);
                }}
                disabled={uploadingAi}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
              {!isFormReady && (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className={`border-2 border-dashed rounded-3xl p-8 sm:p-10 text-center transition-all ${
                    isDragging
                      ? "border-emerald-400 bg-emerald-500/10 scale-[1.01]"
                      : "border-slate-700 bg-slate-950/40 hover:border-slate-600"
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.pdf,application/pdf"
                    className="hidden"
                    onChange={handleFileChange}
                    disabled={uploadingAi}
                  />

                  {uploadingAi ? (
                    <div className="space-y-4 py-4">
                      <div className="relative w-16 h-16 mx-auto">
                        <div className="absolute inset-0 rounded-full border-4 border-emerald-500/20 animate-ping" />
                        <div className="relative flex items-center justify-center w-16 h-16 rounded-full bg-emerald-500/10 border border-emerald-500/40 text-emerald-400">
                          <Loader2 className="w-8 h-8 animate-spin" />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-white">{aiStepText || "Procesando documento..."}</p>
                        <p className="text-xs text-slate-400">
                          Extrayendo RUC, proveedor, montos y lista de productos con IA...
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center">
                        <UploadCloud className="w-7 h-7" />
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm sm:text-base font-bold text-white">
                          Arrastra tu factura aquí o selecciónala
                        </p>
                        <p className="text-xs text-slate-400">
                          Admite PDF, JPG, PNG o WebP (facturas, boletas, recibos por honorarios)
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-white font-bold text-xs sm:text-sm shadow-md shadow-emerald-500/20 transition-all"
                      >
                        <UploadCloud className="w-4 h-4" />
                        Seleccionar Archivo (Foto o PDF)
                      </button>
                    </div>
                  )}
                </div>
              )}

              {aiError && (
                <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-3 text-rose-300 text-xs sm:text-sm">
                  <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                  <div className="flex-1 space-y-1">
                    <p className="font-bold text-rose-200">No se pudo procesar la factura</p>
                    <p>{aiError}</p>
                  </div>
                </div>
              )}

              {/* Formulario de revisión tras extracción con IA */}
              {isFormReady && aiAvisos.length > 0 && (
                <div className="mb-3 space-y-1 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                  {aiAvisos.map((a, i) => <p key={i}>⚠️ {a}</p>)}
                </div>
              )}
              {isFormReady && (
                <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                  <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      Datos extraídos con éxito por la IA. Revisa y confirma:
                    </div>
                    {formData.urlArchivo && (
                      <a
                        href={formData.urlArchivo}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-emerald-400 hover:underline"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Ver archivo
                      </a>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        Tipo de Documento
                      </label>
                      <select
                        value={formData.tipoDocumento}
                        onChange={(e) => setFormData({ ...formData, tipoDocumento: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:border-emerald-500 focus:outline-none"
                      >
                        <option value="Factura">Factura</option>
                        <option value="Boleta de Venta">Boleta de Venta</option>
                        <option value="Recibo por Honorarios">Recibo por Honorarios</option>
                        <option value="Nota de Crédito">Nota de Crédito</option>
                        <option value="Comprobante">Comprobante / Ticket</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        N° de Comprobante (Serie-Número)
                      </label>
                      <input
                        type="text"
                        placeholder="ej: F001-00000168"
                        value={formData.numeroDocumento || ""}
                        onChange={(e) => setFormData({ ...formData, numeroDocumento: e.target.value.toUpperCase() })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-mono focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        Fecha de Emisión
                      </label>
                      <input
                        type="date"
                        value={formData.fecha}
                        onChange={(e) => {
                          const nuevaFecha = e.target.value;
                          let nuevaAlerta = formData.fechaAlerta;
                          try {
                            const d = new Date(nuevaFecha);
                            if (!isNaN(d.getTime())) {
                              d.setDate(d.getDate() + 25);
                              nuevaAlerta = d.toISOString().split("T")[0];
                            }
                          } catch {}
                          setFormData({ ...formData, fecha: nuevaFecha, fechaAlerta: nuevaAlerta });
                        }}
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        RUC del Emisor / Proveedor
                      </label>
                      <input
                        type="text"
                        maxLength={11}
                        placeholder="ej: 10472490228"
                        value={formData.ruc}
                        onChange={(e) => setFormData({ ...formData, ruc: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-mono focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        Monto Total ({formData.moneda === "USD" ? "US$" : "S/"}){formData.igv != null ? ` · IGV ${Number(formData.igv).toFixed(2)}` : ""}
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="0.00"
                        value={formData.monto}
                        onChange={(e) => setFormData({ ...formData, monto: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-emerald-400 font-bold focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        Emisor / Proveedor (Razón Social o Nombre)
                      </label>
                      <input
                        type="text"
                        placeholder="ej: RUIZ MELENDEZ RICHARDS MANACES ERASMO"
                        value={formData.emisor}
                        onChange={(e) => setFormData({ ...formData, emisor: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    {/* Descripción de Productos / Compras */}
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        Descripción de Productos / Compras
                      </label>
                      <textarea
                        rows={3}
                        placeholder="ej: Chicha de jora 1 Lt (1 un), Arroz norteño con panceta (1 un), Trio de mini causas"
                        value={formData.concepto}
                        onChange={(e) => setFormData({ ...formData, concepto: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:border-emerald-500 focus:outline-none leading-relaxed"
                      />
                    </div>

                    {/* Plazo de Entrega al Contador */}
                    <div className="sm:col-span-2 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-bold text-amber-300 flex items-center gap-1.5">
                          <Clock className="w-4 h-4 text-amber-400" />
                          Fecha Límite para Entrega al Contador (Plazo de 25 días)
                        </label>
                        <span className="text-[11px] text-amber-400 font-semibold">
                          Calculado automáticamente
                        </span>
                      </div>
                      <input
                        type="date"
                        value={formData.fechaAlerta}
                        onChange={(e) => setFormData({ ...formData, fechaAlerta: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-amber-500/40 text-xs text-white focus:border-amber-400 focus:outline-none"
                      />
                      <p className="text-[11px] text-slate-400">
                        El sistema te alertará automáticamente al celular cuando esta fecha se aproxime o se cumpla.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 sm:px-6 py-4 border-t border-slate-800 bg-slate-950/70 flex items-center justify-between gap-3">
              {isFormReady ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setIsFormReady(false);
                      setAiError(null);
                    }}
                    className="text-xs text-slate-400 hover:text-white px-3 py-2 rounded-xl hover:bg-slate-800/40"
                  >
                    Escanear otro archivo
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsAiModalOpen(false)}
                      className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-semibold"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveDocument}
                      disabled={savingDoc}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-white font-bold text-xs shadow-md shadow-emerald-500/20 transition-all disabled:opacity-50"
                    >
                      {savingDoc ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Guardando...
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          {editingId ? "Guardar cambios" : "Guardar Factura en el Sistema"}
                        </>
                      )}
                    </button>
                  </div>
                </>
              ) : (
                <div className="w-full flex justify-end">
                  <button
                    type="button"
                    onClick={() => setIsAiModalOpen(false)}
                    disabled={uploadingAi}
                    className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-semibold"
                  >
                    Cerrar
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL 2: REGISTRO MANUAL DE FACTURA O RECIBO                */}
      {/* ============================================================ */}
      {isManualModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-800 bg-slate-950/50">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-sky-500/10 text-sky-400 border border-sky-500/20">
                  <Plus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-white">{editingId ? "Editar comprobante" : "Nuevo Registro Manual"}</h3>
                  <p className="text-xs text-slate-400">{editingId ? "Corrige los datos que se leyeron mal y guarda los cambios" : "Ingresa los datos del documento contable"}</p>
                </div>
              </div>
              <button
                onClick={() => setIsManualModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Tipo de Documento</label>
                  <select
                    value={formData.tipoDocumento}
                    onChange={(e) => setFormData({ ...formData, tipoDocumento: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:border-sky-500 focus:outline-none"
                  >
                    <option value="Factura">Factura</option>
                    <option value="Boleta de Venta">Boleta de Venta</option>
                    <option value="Recibo por Honorarios">Recibo por Honorarios</option>
                    <option value="Nota de Crédito">Nota de Crédito</option>
                    <option value="Comprobante">Comprobante</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">N° de Comprobante</label>
                  <input
                    type="text"
                    placeholder="ej: F001-00000168"
                    value={formData.numeroDocumento || ""}
                    onChange={(e) => setFormData({ ...formData, numeroDocumento: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-mono focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Fecha de Emisión</label>
                  <input
                    type="date"
                    value={formData.fecha}
                    onChange={(e) => {
                      const nf = e.target.value;
                      let na = formData.fechaAlerta;
                      try {
                        const d = new Date(nf);
                        if (!isNaN(d.getTime())) {
                          d.setDate(d.getDate() + 25);
                          na = d.toISOString().split("T")[0];
                        }
                      } catch {}
                      setFormData({ ...formData, fecha: nf, fechaAlerta: na });
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">RUC</label>
                  <input
                    type="text"
                    maxLength={11}
                    placeholder="20123456789"
                    value={formData.ruc}
                    onChange={(e) => setFormData({ ...formData, ruc: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-mono focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Monto Total (S/.)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={formData.monto}
                    onChange={(e) => setFormData({ ...formData, monto: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-emerald-400 font-bold focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-300 mb-1">Emisor / Proveedor</label>
                  <input
                    type="text"
                    placeholder="Razón Social o Nombre"
                    value={formData.emisor}
                    onChange={(e) => setFormData({ ...formData, emisor: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Descripción de Productos / Compras
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Detalle o descripción de los bienes adquiridos"
                    value={formData.concepto}
                    onChange={(e) => setFormData({ ...formData, concepto: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 space-y-1.5">
                  <label className="block text-xs font-bold text-amber-300 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    Fecha Límite para Entrega al Contador (Plazo 25 días)
                  </label>
                  <input
                    type="date"
                    value={formData.fechaAlerta}
                    onChange={(e) => setFormData({ ...formData, fechaAlerta: e.target.value })}
                    className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-amber-500/30 text-xs text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="px-5 sm:px-6 py-4 border-t border-slate-800 bg-slate-950/70 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsManualModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveDocument}
                disabled={savingDoc}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 active:scale-95 text-white font-bold text-xs shadow-md shadow-sky-500/20 transition-all disabled:opacity-50"
              >
                {savingDoc ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                {editingId ? "Guardar cambios" : "Guardar Documento"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
