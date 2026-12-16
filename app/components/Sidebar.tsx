"use client";

import React from "react";
import {
  LayoutGrid,
  ClipboardPlus,
  Users,
  Wrench,
  FolderOpen,
  IdCard,
  CreditCard,
  HardHat,
  Receipt,
  Globe,
  Box,
  MapPinned,
  LogOut,
  ArrowUpRight,
  X,
} from "lucide-react";
import Link from "next/link";

export type NavView =
  | "resumen"
  | "ficha_registro"
  | "registros"
  | "expedientes"
  | "documentos"
  | "pagos"
  | "maestros"
  | "consulta_dni"
  | "contabilidad"
  | "analytics"
  | "landing_config"
  | "modelos_3d"
  | "ubicaciones"
  | "ficha_beneficiario";

type NavItem = {
  id: NavView;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
};

type NavGroup = { title: string; items: NavItem[] };

/* Navegación organizada por flujo de trabajo: así cada módulo vive
   junto a los que se usan antes y después de él. */
export const NAV_GROUPS: NavGroup[] = [
  {
    title: "Inicio",
    items: [{ id: "resumen", label: "Resumen", hint: "Mapa e indicadores", icon: LayoutGrid }],
  },
  {
    title: "Expedientes",
    items: [
      { id: "ficha_registro", label: "Nueva postulación", hint: "Ficha de registro", icon: ClipboardPlus },
      { id: "registros", label: "Beneficiarios", hint: "Lista y estados", icon: Users },
      { id: "ubicaciones", label: "Ubicaciones", hint: "Planos catastrales y lotes", icon: MapPinned },
      { id: "expedientes", label: "Expediente técnico", hint: "Planos, presupuesto, cronograma", icon: Wrench },
      { id: "documentos", label: "Documentos", hint: "PDF e imágenes", icon: FolderOpen },
      { id: "consulta_dni", label: "Consulta DNI", hint: "Búsqueda RENIEC", icon: IdCard },
    ],
  },
  {
    title: "Obra y costos",
    items: [
      { id: "pagos", label: "Cronograma de pagos", hint: "Financieras y desembolsos", icon: CreditCard },
      { id: "maestros", label: "Maestros de obra", hint: "Asignación y avance", icon: HardHat },
      { id: "contabilidad", label: "Contabilidad", hint: "Facturas y recibos", icon: Receipt },
    ],
  },
  {
    title: "Sitio web",
    items: [
      { id: "landing_config", label: "Contenido de la web", hint: "Textos, fotos y bot", icon: Globe },
      { id: "modelos_3d", label: "Modelos 3D", hint: "Catálogo de viviendas", icon: Box },
    ],
  },
];

export function findNavItem(view: NavView): { group: string; item: NavItem } | null {
  for (const g of NAV_GROUPS) {
    const item = g.items.find((i) => i.id === view);
    if (item) return { group: g.title, item };
  }
  return null;
}

interface SidebarProps {
  activeView: NavView;
  onSelectView: (view: NavView) => void;
  onLogout?: () => void;
  onClose?: () => void;
}

export default function Sidebar({ activeView, onSelectView, onLogout, onClose }: SidebarProps) {
  return (
    <aside className="relative flex h-full w-72 select-none flex-col bg-slate-950 sm:w-[288px]">
      {/* Marca */}
      <div className="flex items-center justify-between gap-3 px-5 pb-4 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white">
            <img src="/logo.jpg" alt="" className="h-full w-full object-contain p-1" />
          </div>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[15px] font-semibold tracking-[-0.01em] text-white">Maza Quiroz</p>
            <p className="truncate text-[12px] text-slate-400">Panel de gestión</p>
          </div>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="flex size-10 items-center justify-center rounded-full bg-white/[0.06] text-slate-300 transition-colors hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Cerrar menú"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      {/* Navegación por flujo */}
      <nav aria-label="Módulos" className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-3 pb-3 pt-1">
        {NAV_GROUPS.map((group) => (
          <div key={group.title}>
            <p className="flex items-center gap-2 px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
              <span className="size-1 rounded-full bg-sky-400" aria-hidden="true" />
              {group.title}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const isActive = activeView === item.id;
                const Icon = item.icon;
                return (
                  <li key={item.id}>
                    <button
                      onClick={() => {
                        onSelectView(item.id);
                        onClose?.();
                      }}
                      aria-current={isActive ? "page" : undefined}
                      className={`group flex w-full items-center gap-3 rounded-full py-1 pl-1 pr-4 text-left transition-colors duration-200 ${
                        isActive ? "bg-white text-slate-950" : "text-slate-300 hover:bg-white/[0.05] hover:text-white"
                      }`}
                    >
                      <span
                        className={`flex size-8 shrink-0 items-center justify-center rounded-full transition-colors duration-200 ${
                          isActive ? "bg-slate-950 text-white" : "bg-white/[0.05] text-slate-400 group-hover:text-white"
                        }`}
                      >
                        <Icon className="size-4" strokeWidth={1.75} />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[14px] font-medium leading-tight tracking-[-0.005em]">{item.label}</span>
                        <span className={`block truncate text-[12px] leading-tight ${isActive ? "text-slate-600" : "text-slate-500"}`}>{item.hint}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Pie: volver a la web y salir */}
      <div className="space-y-1 border-t border-slate-800 px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <Link
          href="/?web=1"
          className="group flex items-center justify-between rounded-full px-4 py-2.5 text-[14px] font-medium text-slate-300 transition-colors hover:bg-white/[0.05] hover:text-white"
        >
          <span className="flex items-center gap-3">
            <Globe className="size-4 text-slate-400" strokeWidth={1.75} />
            Ver página web
          </span>
          <ArrowUpRight className="size-4 text-slate-500 transition-transform duration-300 group-hover:rotate-45" />
        </Link>
        {onLogout && (
          <button
            onClick={onLogout}
            className="flex w-full items-center gap-3 rounded-full px-4 py-2.5 text-[14px] font-medium text-slate-400 transition-colors hover:bg-rose-500/10 hover:text-rose-300"
          >
            <LogOut className="size-4" strokeWidth={1.75} />
            Cerrar sesión
          </button>
        )}
      </div>
    </aside>
  );
}
