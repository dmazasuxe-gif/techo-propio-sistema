"use client";

import React from 'react';
import { Box, Maximize2, Layers, Play, ArrowRight } from 'lucide-react';
import { ModeloVivienda } from '@/app/types';

interface ModeloCardProps {
  modelo: ModeloVivienda;
  onOpenVisor: (modelo: ModeloVivienda) => void;
}

export default function ModeloCard({ modelo, onOpenVisor }: ModeloCardProps) {
  const [isExpanded, setIsExpanded] = React.useState(false);

  return (
    <article className="group flex h-full flex-col">
      {/* Portada: un toque abre el visor (también en celular) */}
      <div
        onClick={() => onOpenVisor(modelo)}
        className="relative aspect-[4/3] w-full cursor-pointer overflow-hidden rounded-[28px] bg-ink/[0.05]"
        role="button"
        tabIndex={0}
        aria-label={`Ver modelo 3D de ${modelo.nombre}`}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpenVisor(modelo); } }}
      >
        {modelo.imagenUrl ? (
          <img
            src={modelo.imagenUrl}
            alt={modelo.nombre}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-700 ease-out-expo group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center text-ink-faint">
            <Box className="mb-2 size-10" />
            <span className="text-[14px]">Sin imagen</span>
          </div>
        )}

        <span className="absolute left-4 top-4 z-10 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[13px] font-medium text-ink">
          <Play className="size-3 fill-ink" aria-hidden="true" />
          3D interactivo
        </span>

        <span className="absolute bottom-4 right-4 z-10 flex size-12 items-center justify-center rounded-full bg-white text-ink shadow-lg transition-transform duration-500 ease-out-expo group-hover:rotate-[-45deg]" aria-hidden="true">
          <ArrowRight className="size-5" />
        </span>
      </div>

      {/* Datos de la vivienda */}
      <div className="flex flex-1 flex-col pt-5">
        <h3 className="text-[20px] font-medium leading-[1.25] tracking-[-0.02em] text-ink">{modelo.nombre}</h3>

        {modelo.descripcion && (
          <div className="mt-2">
            <p className={`text-[15px] leading-[1.65] text-ink-soft ${isExpanded ? '' : 'line-clamp-2'}`}>
              {modelo.descripcion}
            </p>
            {modelo.descripcion.length > 90 && (
              <button
                onClick={() => setIsExpanded(!isExpanded)}
                className="mt-1 text-[14px] font-medium text-ink underline decoration-ink/25 underline-offset-4 transition-colors hover:decoration-ink"
                aria-expanded={isExpanded}
              >
                {isExpanded ? 'Leer menos' : 'Leer más'}
              </button>
            )}
          </div>
        )}

        <dl className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-ink/[0.08] pt-3 text-[14px] text-ink-soft">
          <div className="flex items-center gap-1.5">
            <Maximize2 className="size-3.5 text-accent" aria-hidden="true" />
            <dt className="sr-only">Dimensiones</dt>
            <dd className="font-medium text-ink">{modelo.dimensiones || "—"}</dd>
          </div>
          <span className="h-3.5 w-px bg-ink/15" aria-hidden="true" />
          <div className="flex items-center gap-1.5">
            <Layers className="size-3.5 text-accent" aria-hidden="true" />
            <dt className="sr-only">Área</dt>
            <dd className="font-medium text-ink">{modelo.areaM2 ? `${modelo.areaM2} m²` : "—"}</dd>
          </div>
          {modelo.tipoTecho && (
            <>
              <span className="h-3.5 w-px bg-ink/15" aria-hidden="true" />
              <div className="min-w-0">
                <dt className="sr-only">Techo</dt>
                <dd className="truncate" title={modelo.tipoTecho}>{modelo.tipoTecho}</dd>
              </div>
            </>
          )}
        </dl>

        <button
          onClick={() => onOpenVisor(modelo)}
          className="mt-5 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-ink px-5 text-[15px] font-medium text-white transition-colors hover:bg-[#2a2b2e] active:scale-[0.98]"
        >
          <Play className="size-4 fill-white" aria-hidden="true" />
          Explorar en 3D
        </button>
      </div>
    </article>
  );
}
