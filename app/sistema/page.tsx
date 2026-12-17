"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import confetti from "canvas-confetti";
import { Beneficiario, Dimensiones, Insumo, PartidaAPU } from "../types";
import { BENEFICIARIOS_INICIALES } from "../constants/initialData";
import {
  ArrowLeft,
  User,
  Wrench,
  Hourglass,
  FileText,
  CheckCircle2,
  Menu,
  RotateCw,
  Sparkles,
  Map,
  ClipboardList,
  Users,
  CreditCard,
  Hammer,
  Globe
} from "lucide-react";

import Sidebar, { NavView, findNavItem } from "../components/Sidebar";
import PeruMap from "../components/PeruMap";
import BeneficiaryFicha from "../components/BeneficiaryFicha";
import DocumentManager from "../components/DocumentManager";
import ExpedientesView from "../components/ExpedientesView";
import FullRegistrationForm from "../components/FullRegistrationForm";
import AsistenteSistema from "../components/AsistenteSistema";
import PresupuestoSheet, { type ParametrosPresupuesto } from "../components/PresupuestoSheet";
import CronogramaObra, { type TareaGantt } from "../components/CronogramaObra";
import PlanosIngenieria from "../components/PlanosIngenieria";
import CronogramaPagos from "../components/CronogramaPagos";
import CronogramaMaestros from "../components/CronogramaMaestros";
import ConsultaDniView from "../components/ConsultaDniView";
import LoginScreen from "../components/LoginScreen";
import { LandingCMS } from "./components/LandingCMS";
import DocumentosContables from "../components/DocumentosContables";
import ModelosViviendaAdmin from "../components/admin/ModelosViviendaAdmin";
import UbicacionesView from "../components/ubicaciones/UbicacionesView";
import ExpedienteTecnicoGrid from "../components/ExpedienteTecnicoGrid";
import { conDatoNotas, datoNotas } from "@/lib/notas";

const VIEW_META: Record<
  NavView,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  resumen: { label: "Resumen General", icon: Map },
  ficha_registro: { label: "Ficha de Registro", icon: ClipboardList },
  registros: { label: "Beneficiarios", icon: Users },
  expedientes: { label: "Expediente Técnico", icon: Wrench },
  documentos: { label: "Documentos", icon: FileText },
  pagos: { label: "Cronograma de Pagos", icon: CreditCard },
  maestros: { label: "Maestros de Obra", icon: Hammer },
  consulta_dni: { label: "Consulta DNI", icon: Sparkles },
  contabilidad: { label: "Contabilidad", icon: FileText },
  modelos_3d: { label: "Modelos 3D", icon: Sparkles },
  landing_config: { label: "Config Landing", icon: Globe },
  analytics: { label: "Analíticas", icon: Globe },
  ubicaciones: { label: "Ubicaciones", icon: Map },
  ficha_beneficiario: { label: "Ficha familiar", icon: Users },
};

export default function Home() {
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false);
  const [authChecked, setAuthChecked] = useState<boolean>(false);
  const [beneficiarios, setBeneficiarios] = useState<Beneficiario[]>(BENEFICIARIOS_INICIALES);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingBeneficiaryForForm, setEditingBeneficiaryForForm] = useState<Beneficiario | null>(null);
  const [activeTab, setActiveTab] = useState<string>("presupuesto");
  // Expediente técnico: lista de tarjetas o el expediente abierto
  const [tecnicoAbierto, setTecnicoAbierto] = useState(false);
  
  // Navigation View State
  const [activeNavView, setActiveNavView] = useState<NavView>("resumen");
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  // Dynamic engineering simulation states
  const [dimensiones, setDimensiones] = useState<Dimensiones>({
    largo: 6.5,
    ancho: 5.5,
    altura: 2.8,
    espesorMuro: 0.15,
    habitaciones: 2,
  });
  const [insumos, setInsumos] = useState<Insumo[]>([]);
  const [partidasApu, setPartidasApu] = useState<PartidaAPU[]>([]);

  // Fetch Presupuesto Master
  useEffect(() => {
    const fetchPresupuestoMaster = async () => {
      try {
        const res = await fetch("/api/presupuesto-master");
        if (res.ok) {
          const data = await res.json();
          setInsumos(data.insumos || []);
          setPartidasApu(data.partidas || []);
        }
      } catch (err) {
        console.error("Error fetching presupuesto maestro:", err);
      }
    };
    fetchPresupuestoMaster();
  }, []);

  const handleSavePresupuestoMaster = async (newPartidas: PartidaAPU[]) => {
    try {
      const res = await fetch("/api/presupuesto-master", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ insumos, partidas: newPartidas }),
      });
      if (!res.ok) throw new Error("No se pudo guardar la plantilla");
      setPartidasApu(newPartidas);
    } catch (err) {
      console.error("Error saving presupuesto maestro:", err);
      throw err;
    }
  };

  const selectedBeneficiary = beneficiarios.find((b) => b.id === selectedId);
  // Cronograma de obra guardado en el expediente (memorizado: si se recalcula en cada render,
  // el componente pierde los cambios que el usuario aún no guardó)
  const planosObra = useMemo(() => datoNotas<React.ComponentProps<typeof PlanosIngenieria>["planos"]>(selectedBeneficiary?.notas, "planosIngenieria") || [], [selectedBeneficiary?.notas]);
  // Presupuesto propio del beneficiario (si aún no tiene, parte de la plantilla general)
  const presupuestoBen = useMemo(
    () => datoNotas<{ items?: PartidaAPU[] } & Partial<ParametrosPresupuesto>>(selectedBeneficiary?.notas, "presupuesto"),
    [selectedBeneficiary?.notas]
  );
  const ubicacionSel = selectedBeneficiary
    ? [selectedBeneficiary.centroPoblado || selectedBeneficiary.distrito, selectedBeneficiary.manzana ? `Mz ${selectedBeneficiary.manzana}` : "", selectedBeneficiary.lote ? `Lt ${selectedBeneficiary.lote}` : ""].filter(Boolean).join(" · ")
    : "";
  const tareasObra = useMemo<TareaGantt[]>(() => datoNotas<TareaGantt[]>(selectedBeneficiary?.notas, "cronogramaObra") || [], [selectedBeneficiary?.notas]);

  const handleNavSelect = (view: NavView) => {
    setActiveNavView(view);
    setMobileMenuOpen(false);
    // Expediente técnico siempre empieza en las tarjetas de beneficiarios
    if (view === "expedientes") setTecnicoAbierto(false);
  };

  // Sync Dimensiones with selected beneficiary
  useEffect(() => {
    if (selectedBeneficiary?.notas) {
      try {
        const parsed = JSON.parse(selectedBeneficiary.notas);
        if (parsed.dimensiones) {
          setDimensiones(parsed.dimensiones);
          return;
        }
      } catch {}
    }
    setDimensiones({ largo: 6.5, ancho: 5.5, altura: 2.8, espesorMuro: 0.15, habitaciones: 2 });
  }, [selectedId, beneficiarios]);

  const handleSaveExpedienteData = (key: string, data: any) => {
    if (!selectedBeneficiary) return;
    // conserva las observaciones escritas por el usuario
    const updatedBeneficiario = { ...selectedBeneficiary, notas: conDatoNotas(selectedBeneficiary.notas, key, data) };
    return handleEditBeneficiary(updatedBeneficiario);
  };

  const loadBeneficiarios = useCallback(async () => {
    try {
      const res = await fetch("/api/beneficiarios");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          setBeneficiarios(data);
        }
      }
    } catch (err) {
      console.error("Error cargando beneficiarios desde API:", err);
    }
  }, []);

  // La sesión vive en una cookie httpOnly: el servidor es quien decide si es válida.
  useEffect(() => {
    localStorage.removeItem("techo-propio-logged-in"); // marca antigua, ya no se usa
    fetch("/api/auth/session", { cache: "no-store" })
      .then((res) => {
        if (res.ok) {
          setIsLoggedIn(true);
          loadBeneficiarios();
        }
      })
      .catch(() => {})
      .finally(() => setAuthChecked(true));
  }, [loadBeneficiarios]);

  const handleLoginStatus = (status: boolean) => {
    setIsLoggedIn(status);
    if (status) {
      loadBeneficiarios();
    } else {
      fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    }
  };

  const handleSaveBeneficiary = async (updated: Beneficiario) => {
    const exists = beneficiarios.some((b) => b.id === updated.id);
    if (exists) {
      setBeneficiarios((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      fetch("/api/beneficiarios", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updated),
      })
        .then((r) => { if (!r.ok) throw new Error(); })
        .catch(() => alert("No se pudo guardar la ficha en la base de datos. Revisa tu conexión e inténtalo de nuevo."));
    } else {
      setBeneficiarios((prev) => [updated, ...prev]);
      setSelectedId(updated.id);
      setActiveNavView("ficha_beneficiario");
      fetch("/api/beneficiarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updated),
      })
        .then((r) => { if (!r.ok) throw new Error(); })
        .catch(() => alert("No se pudo registrar al beneficiario en la base de datos. Revisa tu conexión e inténtalo de nuevo."));
    }
    confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 } });
  };

  const handleDeleteBeneficiary = async (id: string) => {
    setBeneficiarios((prev) => prev.filter((b) => b.id !== id));
    if (selectedId === id) setSelectedId(null);
    fetch(`/api/beneficiarios?id=${id}`, { method: "DELETE" }).catch(console.error);
  };

  const handleEditBeneficiary = async (updated: Beneficiario) => {
    setBeneficiarios((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    // devuelve la promesa: quien guarde puede avisar si falló
    const res = await fetch("/api/beneficiarios", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updated),
    });
    if (!res.ok) throw new Error("No se pudo guardar en la base de datos");
  };

  const nextAutoId = `REG-${String(beneficiarios.length + 1).padStart(4, "0")}`;
  const currentViewMeta = VIEW_META[activeNavView] || { label: "Panel", icon: Sparkles };
  const currentNav = activeNavView === "ficha_beneficiario" ? null : findNavItem(activeNavView);
  const CurrentViewIcon = currentNav?.item.icon || currentViewMeta.icon;

  if (!authChecked) {
    return <div className="h-[100svh] w-full bg-[#111113]" aria-busy="true" />;
  }

  if (!isLoggedIn) {
    return <LoginScreen onLogin={() => handleLoginStatus(true)} />;
  }

  return (
    <div className="theme-sistema flex h-[100svh] w-full overflow-hidden">
      {/* ── Barra lateral de escritorio ── */}
      <div className="hidden lg:flex lg:flex-shrink-0 lg:border-r lg:border-slate-800">
        <Sidebar
          activeView={activeNavView === "ficha_beneficiario" ? "registros" : activeNavView}
          onSelectView={handleNavSelect}
          onLogout={() => handleLoginStatus(false)}
        />
      </div>

      {/* ── MOBILE Drawer overlay (iOS Sheet) ── */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 lg:hidden animate-in fade-in duration-200"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* ── MOBILE Drawer panel (Slide-over) ── */}
      <div
        className={`fixed inset-y-0 left-0 z-50 flex flex-col overflow-hidden rounded-r-[28px] lg:hidden transition-transform duration-300 ease-out-expo ${
          mobileMenuOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full"
        }`}
        aria-hidden={!mobileMenuOpen}
      >
        <Sidebar
          activeView={activeNavView === "ficha_beneficiario" ? "registros" : activeNavView}
          onSelectView={handleNavSelect}
          onLogout={() => {
            handleLoginStatus(false);
            setMobileMenuOpen(false);
          }}
          onClose={() => setMobileMenuOpen(false)}
        />
      </div>

      {/* ── Main App Content Area ── */}
      <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden">
        {/* Encabezado: dónde estoy (flujo / módulo) y acciones */}
        <header className="sticky top-0 z-20 flex flex-shrink-0 items-center justify-between gap-3 border-b border-slate-800 bg-slate-950/90 px-3 py-2.5 pt-[calc(env(safe-area-inset-top,0px)+0.625rem)] backdrop-blur-xl sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-white transition-colors hover:bg-white/10 active:scale-95 lg:hidden"
              aria-label="Abrir menú"
              aria-expanded={mobileMenuOpen}
            >
              <Menu className="size-4" />
            </button>
            <span className="hidden size-10 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-white sm:flex">
              <CurrentViewIcon className="size-4" />
            </span>
            <div className="min-w-0 leading-tight">
              {currentNav && (
                <p className="truncate text-[12px] text-slate-500">{currentNav.group}</p>
              )}
              <h1 className="truncate text-[16px] font-medium tracking-[-0.015em] text-white sm:text-[18px]">
                {currentNav?.item.label || currentViewMeta.label}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
          <AsistenteSistema />
          <button
            onClick={() => {
              loadBeneficiarios();
              confetti({ particleCount: 30, spread: 50, origin: { y: 0.2 } });
            }}
            className="flex min-h-10 shrink-0 items-center gap-2 rounded-full bg-white/[0.06] px-3.5 text-[13px] font-medium text-slate-200 transition-colors hover:bg-white/10 hover:text-white active:scale-95"
            title="Actualizar datos"
          >
            <RotateCw className="size-4" />
            <span className="hidden sm:inline">Actualizar</span>
          </button>
          </div>
        </header>

        {/* View Router (Edge-to-edge Native Scrolling) */}
        <main className="flex-1 overflow-y-auto overscroll-contain p-3 sm:p-5 md:p-6 space-y-4 md:space-y-6 pb-[max(2rem,calc(env(safe-area-inset-bottom,0px)+1.5rem))]">
          {/* Module 1: Resumen (Mapa Interactivo del Perú) */}
          {activeNavView === "resumen" && (
            <PeruMap
              beneficiarios={beneficiarios}
              onSelectDepartmentFilter={() => {
                setActiveNavView("registros");
              }}
              onRefresh={() => {
                loadBeneficiarios();
                confetti({ particleCount: 50, spread: 60 });
              }}
            />
          )}

          {/* Module 2: Registros (Lista de Beneficiarios + Filtros UBIGEO + Excel) */}
          {activeNavView === "registros" && (
            <ExpedientesView
              beneficiarios={beneficiarios}
              onSelectBeneficiary={(id) => {
                setSelectedId(id);
                setActiveNavView("ficha_beneficiario");
              }}
              onDeleteBeneficiary={handleDeleteBeneficiary}
              onEditBeneficiary={(b) => handleEditBeneficiary(b).catch(() => alert("No se pudo guardar el cambio. Revisa tu conexión e inténtalo de nuevo."))}
              onOpenEditForm={(b) => {
                setEditingBeneficiaryForForm(b);
                setActiveNavView("ficha_registro");
              }}
              onRefresh={() => {
                loadBeneficiarios();
                confetti({ particleCount: 50, spread: 60 });
              }}
            />
          )}

          {/* Module 3: Ficha de Registro (Formulario Oficial Completo) */}
          {activeNavView === "ficha_registro" && (
            <FullRegistrationForm
              onSave={(updated) => {
                handleSaveBeneficiary(updated);
                setEditingBeneficiaryForForm(null);
                setActiveNavView("registros");
              }}
              nextId={nextAutoId}
              editingData={editingBeneficiaryForForm}
              onCancelEdit={() => {
                setEditingBeneficiaryForForm(null);
                setActiveNavView("registros");
              }}
            />
          )}

          {/* Module 4: Expediente Técnico e Ingeniería */}
          {/* Ficha familiar del beneficiario (se abre desde Beneficiarios o Ubicaciones) */}
          {activeNavView === "ficha_beneficiario" &&
            (selectedBeneficiary ? (
              <BeneficiaryFicha
                beneficiario={selectedBeneficiary}
                onSave={handleSaveBeneficiary}
                onBack={() => setActiveNavView("registros")}
              />
            ) : (
              <div className="mx-auto mt-6 w-full max-w-xl rounded-[28px] border border-slate-800 bg-slate-900 p-8 text-center">
                <p className="text-[15px] text-slate-400">Elige un beneficiario de la lista para ver su ficha familiar.</p>
                <button onClick={() => setActiveNavView("registros")} className="mt-4 min-h-11 rounded-full bg-white px-5 text-[14px] font-medium text-slate-950 hover:bg-slate-200">
                  Ir a Beneficiarios
                </button>
              </div>
            ))}

          {/* Module 4: Expediente Técnico — tarjetas por beneficiario → presupuesto, cronograma y planos */}
          {activeNavView === "expedientes" &&
            (!tecnicoAbierto || !selectedBeneficiary ? (
              <ExpedienteTecnicoGrid
                beneficiarios={beneficiarios}
                onOpen={(id) => {
                  setSelectedId(id);
                  setActiveTab("presupuesto");
                  setTecnicoAbierto(true);
                }}
              />
            ) : (
              <div className="w-full max-w-7xl mx-auto space-y-6 animate-in fade-in duration-200">
                {/* Header for Selected Beneficiary */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-5 sm:p-6 rounded-[28px] bg-slate-900 border border-slate-800">
                  <div className="space-y-1">
                    <button
                      onClick={() => setTecnicoAbierto(false)}
                      className="inline-flex min-h-9 items-center gap-1.5 text-[13px] text-slate-400 font-medium hover:text-white transition-colors"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Todos los expedientes
                    </button>
                    <h2 className="text-[24px] sm:text-[28px] font-medium tracking-[-0.025em] text-white">
                      {selectedBeneficiary?.postulante}
                    </h2>
                    <p className="text-[14px] text-slate-400">
                      Expediente{" "}
                      <span className="font-medium tabular-nums text-white">
                        {selectedBeneficiary?.id}
                      </span>{" "}
                      — {selectedBeneficiary?.distrito}, {selectedBeneficiary?.departamento}
                    </p>
                  </div>
                  <button
                    onClick={() => setActiveNavView("ficha_beneficiario")}
                    className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white/[0.06] px-4 text-[14px] font-medium text-slate-200 transition-colors hover:bg-white/10"
                  >
                    <User className="w-4 h-4" /> Ver ficha familiar
                  </button>
                </div>

                {/* Navigation Tabs */}
                <div role="tablist" aria-label="Secciones del expediente" className="flex gap-1 overflow-x-auto rounded-full bg-slate-900 p-1 no-print overscroll-contain w-fit max-w-full border border-slate-800">
                  {[
                    { id: "presupuesto", label: "Presupuesto", icon: FileText },
                    { id: "gantt", label: "Cronograma de Obra", icon: Hourglass },
                    { id: "planos", label: "Planos", icon: CheckCircle2 },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      role="tab"
                      aria-selected={activeTab === tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex min-h-10 items-center gap-2 px-4 rounded-full text-[13px] font-medium whitespace-nowrap transition-colors duration-200 ${
                        activeTab === tab.id
                          ? "bg-white text-slate-950"
                          : "text-slate-400 hover:text-white hover:bg-white/[0.05]"
                      }`}
                    >
                      <tab.icon className="w-4 h-4" /> {tab.label}
                    </button>
                  ))}
                </div>

                {/* Tab Views */}
                <div className="py-2">
                  {activeTab === "presupuesto" && (
                    <PresupuestoSheet
                      key={selectedBeneficiary?.id}
                      dimensiones={dimensiones}
                      insumos={insumos}
                      partidasApu={presupuestoBen?.items || partidasApu}
                      esPlantilla={!presupuestoBen?.items}
                      parametros={presupuestoBen}
                      onSaveMaster={async (items, params) => handleSaveExpedienteData("presupuesto", { items, ...params })}
                      onSaveTemplate={handleSavePresupuestoMaster}
                      beneficiario={selectedBeneficiary ? { id: selectedBeneficiary.id, postulante: selectedBeneficiary.postulante, dniPostulante: selectedBeneficiary.dniPostulante, ubicacion: ubicacionSel } : undefined}
                    />
                  )}
                  {activeTab === "gantt" && (
                    <CronogramaObra
                      tareas={tareasObra}
                      onSave={(tareas) => handleSaveExpedienteData("cronogramaObra", tareas)}
                      beneficiario={selectedBeneficiary ? {
                        id: selectedBeneficiary.id,
                        postulante: selectedBeneficiary.postulante,
                        dniPostulante: selectedBeneficiary.dniPostulante,
                        ubicacion: [selectedBeneficiary.centroPoblado || selectedBeneficiary.distrito, selectedBeneficiary.manzana ? `Mz ${selectedBeneficiary.manzana}` : "", selectedBeneficiary.lote ? `Lt ${selectedBeneficiary.lote}` : ""].filter(Boolean).join(" · "),
                      } : undefined}
                    />
                  )}
                  {activeTab === "planos" && (
                    <PlanosIngenieria
                      planos={planosObra}
                      onSave={(planos) => handleSaveExpedienteData("planosIngenieria", planos)}
                    />
                  )}
                </div>
              </div>
            ))}

          {/* Ubicaciones: planos catastrales con los lotes de los beneficiarios */}
          {activeNavView === "ubicaciones" && (
            <UbicacionesView
              beneficiarios={beneficiarios}
              onOpenBeneficiary={(id) => {
                setSelectedId(id);
                setActiveNavView("ficha_beneficiario");
              }}
            />
          )}

          {/* Module 5: Documentos */}
          {activeNavView === "documentos" && (
            <DocumentManager beneficiarios={beneficiarios} onRefresh={loadBeneficiarios} />
          )}

          {/* Module 6: Cronograma de Pagos */}
          {activeNavView === "pagos" && <CronogramaPagos beneficiarios={beneficiarios} />}

          {/* Module 7: Maestros de Obra */}
          {activeNavView === "maestros" && <CronogramaMaestros beneficiarios={beneficiarios} />}

          {/* Module 8: Consulta DNI */}
          {activeNavView === "consulta_dni" && <ConsultaDniView />}

          {/* Module 8.5: Contabilidad */}
          {activeNavView === "contabilidad" && <DocumentosContables />}

          {/* Module 9: Configuración Landing */}
          {activeNavView === "landing_config" && <LandingCMS />}

          {/* Module 10: Modelos 3D Vivienda */}
          {activeNavView === "modelos_3d" && <ModelosViviendaAdmin />}
        </main>
      </div>
    </div>
  );
}
